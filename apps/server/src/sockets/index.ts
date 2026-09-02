import { Server, Socket } from "socket.io";
import { prisma } from "../lib/prisma";
import { verifyPairingJwt, PairingJwtPayload } from "../services/pairing";
import { getMatchState } from "../services/match-state";
import { calculatePoints } from "../services/scoring";
import { writeAudit } from "../services/audit";

// Nempelin data pairing ke tiap socket abis auth sukses
interface AuthedSocket extends Socket {
  data: {
    pairing: PairingJwtPayload;
  };
}

function matchRoom(matchId: string) {
  return `match:${matchId}`;
}

async function broadcastState(io: Server, matchId: string) {
  const state = await getMatchState(matchId);
  if (state) {
    io.to(matchRoom(matchId)).emit("state:update", state);
  }
}

export function setupSocket(io: Server) {
  // Middleware: verifikasi JWT sebelum socket diizinkan connect sama sekali.
  // Client wajib kirim: io(url, { auth: { token: "<JWT_DARI_CLAIM>" } })
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      next(new Error("Token tidak ada"));
      return;
    }

    let payload: PairingJwtPayload;
    try {
      payload = verifyPairingJwt(token);
    } catch {
      next(new Error("Token invalid atau kadaluarsa"));
      return;
    }

    // Cek DevicePairing masih aktif di DB — ini yang bikin admin bisa revoke device real-time
    const pairing = await prisma.devicePairing.findUnique({ where: { id: payload.pairingId } });
    if (!pairing || !pairing.isActive) {
      next(new Error("Pairing tidak aktif"));
      return;
    }

    (socket as AuthedSocket).data.pairing = payload;
    next();
  });

  io.on("connection", (socket: Socket) => {
    const s = socket as AuthedSocket;
    const { matchId, role, pairingId, judgeNumber } = s.data.pairing as any;

    s.join(matchRoom(matchId));
    console.log(`[socket] ${role}${judgeNumber ? " #" + judgeNumber : ""} connect ke match ${matchId}`);

    // Kirim state awal begitu connect, biar client langsung sinkron tanpa nunggu event lain
    getMatchState(matchId).then((state) => {
      if (state) s.emit("state:update", state);
    });

    // ---------------- score:submit (role: JUDGE) ----------------
    s.on("score:submit", async (payload, ack) => {
      try {
        if (role !== "JUDGE") {
          ack?.({ ok: false, error: "Cuma JUDGE yang boleh submit skor" });
          return;
        }

        const { roundId, corner, technique, clientEventId } = payload || {};
        if (!roundId || !corner || !technique || !clientEventId) {
          ack?.({ ok: false, error: "roundId, corner, technique, clientEventId wajib diisi" });
          return;
        }

        // Idempotency: kalau clientEventId udah pernah masuk, jangan insert dobel
        const existing = await prisma.scoreEvent.findUnique({ where: { clientEventId } });
        if (existing) {
          ack?.({ ok: true, scoreEvent: existing, duplicate: true });
          return;
        }

        const match = await prisma.match.findUnique({
          where: { id: matchId },
          include: { ruleSet: true },
        });
        if (!match) {
          ack?.({ ok: false, error: "Match tidak ditemukan" });
          return;
        }

        const points = calculatePoints(technique, match.ruleSet);

        const scoreEvent = await prisma.scoreEvent.create({
          data: {
            matchId,
            roundId,
            devicePairingId: pairingId,
            corner,
            technique,
            points,
            clientEventId,
          },
        });

        ack?.({ ok: true, scoreEvent });
        await broadcastState(io, matchId);
      } catch (err: any) {
        // clientEventId unik bisa race kalau dikirim 2x nyaris bersamaan — anggap sukses aja
        if (err?.code === "P2002") {
          const existing = await prisma.scoreEvent.findUnique({
            where: { clientEventId: payload?.clientEventId },
          });
          ack?.({ ok: true, scoreEvent: existing, duplicate: true });
          return;
        }
        console.error("[score:submit] error:", err);
        ack?.({ ok: false, error: "Gagal menyimpan skor" });
      }
    });

    // ---------------- score:void (role: REFEREE) ----------------
    s.on("score:void", async (payload, ack) => {
      try {
        if (role !== "REFEREE") {
          ack?.({ ok: false, error: "Cuma REFEREE yang boleh void skor" });
          return;
        }
        const { scoreEventId, reason } = payload || {};
        if (!scoreEventId) {
          ack?.({ ok: false, error: "scoreEventId wajib diisi" });
          return;
        }

        const scoreEvent = await prisma.scoreEvent.update({
          where: { id: scoreEventId },
          data: { isVoided: true, voidedAt: new Date(), voidedReason: reason },
        });

        await writeAudit({
          matchId,
          actorRole: role,
          actorPairingId: pairingId,
          action: "SCORE_VOID",
          payload: { scoreEventId, reason },
        });

        ack?.({ ok: true, scoreEvent });
        await broadcastState(io, matchId);
      } catch (err) {
        console.error("[score:void] error:", err);
        ack?.({ ok: false, error: "Gagal void skor" });
      }
    });

    // ---------------- round:start / pause / end (role: REFEREE) ----------------
    s.on("round:start", async (payload, ack) => {
      await handleRoundTransition(s, io, "start", payload, ack);
    });
    s.on("round:pause", async (payload, ack) => {
      await handleRoundTransition(s, io, "pause", payload, ack);
    });
    s.on("round:end", async (payload, ack) => {
      await handleRoundTransition(s, io, "end", payload, ack);
    });

    async function handleRoundTransition(
      socket: AuthedSocket,
      io: Server,
      action: "start" | "pause" | "end",
      payload: any,
      ack: any
    ) {
      try {
        if (role !== "REFEREE") {
          ack?.({ ok: false, error: "Cuma REFEREE yang boleh kontrol round" });
          return;
        }
        const { roundId } = payload || {};
        if (!roundId) {
          ack?.({ ok: false, error: "roundId wajib diisi" });
          return;
        }

        const statusMap = { start: "ONGOING", pause: "PAUSED", end: "FINISHED" } as const;
        const dateFieldMap = { start: "startedAt", pause: "pausedAt", end: "endedAt" } as const;

        const round = await prisma.round.update({
          where: { id: roundId },
          data: { status: statusMap[action], [dateFieldMap[action]]: new Date() },
        });

        await writeAudit({
          matchId,
          actorRole: role,
          actorPairingId: pairingId,
          action: `ROUND_${action.toUpperCase()}`,
          payload: { roundId },
        });

        ack?.({ ok: true, round });
        await broadcastState(io, matchId);
      } catch (err) {
        console.error(`[round:${action}] error:`, err);
        ack?.({ ok: false, error: `Gagal ${action} round` });
      }
    }

    // ---------------- foul:issue (role: REFEREE) ----------------
    s.on("foul:issue", async (payload, ack) => {
      try {
        if (role !== "REFEREE") {
          ack?.({ ok: false, error: "Cuma REFEREE yang boleh kasih foul" });
          return;
        }
        const { corner, type, note, roundId } = payload || {};
        if (!corner || !type) {
          ack?.({ ok: false, error: "corner dan type wajib diisi" });
          return;
        }

        const foul = await prisma.foul.create({
          data: { matchId, roundId, devicePairingId: pairingId, corner, type, note },
        });

        await writeAudit({
          matchId,
          actorRole: role,
          actorPairingId: pairingId,
          action: "FOUL_ISSUE",
          payload: { corner, type, note },
        });

        ack?.({ ok: true, foul });
        await broadcastState(io, matchId);
      } catch (err) {
        console.error("[foul:issue] error:", err);
        ack?.({ ok: false, error: "Gagal mencatat foul" });
      }
    });

    // ---------------- match:finish (role: REFEREE) ----------------
    s.on("match:finish", async (payload, ack) => {
      try {
        if (role !== "REFEREE") {
          ack?.({ ok: false, error: "Cuma REFEREE yang boleh finish match" });
          return;
        }
        const { winner } = payload || {};
        if (!winner) {
          ack?.({ ok: false, error: "winner wajib diisi (RED/BLUE/DRAW)" });
          return;
        }

        const match = await prisma.match.update({
          where: { id: matchId },
          data: { status: "FINISHED", winner },
        });

        await writeAudit({
          matchId,
          actorRole: role,
          actorPairingId: pairingId,
          action: "MATCH_FINISH",
          payload: { winner },
        });

        ack?.({ ok: true, match });
        await broadcastState(io, matchId);
      } catch (err) {
        console.error("[match:finish] error:", err);
        ack?.({ ok: false, error: "Gagal finish match" });
      }
    });

    // ---------------- heartbeat (semua role) ----------------
    s.on("heartbeat", async () => {
      await prisma.devicePairing.update({
        where: { id: pairingId },
        data: { lastHeartbeatAt: new Date() },
      });
    });

    s.on("disconnect", () => {
      console.log(`[socket] ${role}${judgeNumber ? " #" + judgeNumber : ""} disconnect dari match ${matchId}`);
    });
  });
}
