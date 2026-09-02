import { Server, Socket } from "socket.io";
import { prisma } from "../lib/prisma";
import { verifyPairingJwt, PairingJwtPayload } from "../services/pairing";
import { getMatchState } from "../services/match-state";
import { calculatePoints } from "../services/scoring";
import { writeAudit } from "../services/audit";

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

// Aturan transisi round yang valid — dari status apa, boleh pindah ke aksi apa.
// Ini yang bikin server "nolak" tombol yang dipencet di kondisi gak masuk akal,
// bukan cuma nurut apapun yang dikirim client.
const ALLOWED_FROM: Record<"start" | "pause" | "end", Array<"PENDING" | "ONGOING" | "PAUSED" | "FINISHED">> = {
  start: ["PENDING", "PAUSED"],
  pause: ["ONGOING"],
  end: ["ONGOING", "PAUSED"],
};

export function setupSocket(io: Server) {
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
        if (match.status === "FINISHED") {
          ack?.({ ok: false, error: "Match sudah selesai, tidak bisa submit skor" });
          return;
        }

        const round = await prisma.round.findUnique({ where: { id: roundId } });
        if (!round) {
          ack?.({ ok: false, error: "Round tidak ditemukan" });
          return;
        }
        if (round.status !== "ONGOING") {
          ack?.({ ok: false, error: `Round belum berjalan (status: ${round.status}), gak bisa submit skor` });
          return;
        }

        const points = calculatePoints(technique, match.ruleSet);

        const scoreEvent = await prisma.scoreEvent.create({
          data: { matchId, roundId, devicePairingId: pairingId, corner, technique, points, clientEventId },
        });

        ack?.({ ok: true, scoreEvent });
        await broadcastState(io, matchId);
      } catch (err: any) {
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
          matchId, actorRole: role, actorPairingId: pairingId,
          action: "SCORE_VOID", payload: { scoreEventId, reason },
        });

        ack?.({ ok: true, scoreEvent });
        await broadcastState(io, matchId);
      } catch (err) {
        console.error("[score:void] error:", err);
        ack?.({ ok: false, error: "Gagal void skor" });
      }
    });

    // ---------------- round:start / pause / end (role: REFEREE) ----------------
    s.on("round:start", async (payload, ack) => handleRoundTransition("start", payload, ack));
    s.on("round:pause", async (payload, ack) => handleRoundTransition("pause", payload, ack));
    s.on("round:end", async (payload, ack) => handleRoundTransition("end", payload, ack));

    async function handleRoundTransition(action: "start" | "pause" | "end", payload: any, ack: any) {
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

        const match = await prisma.match.findUnique({ where: { id: matchId } });
        if (!match) {
          ack?.({ ok: false, error: "Match tidak ditemukan" });
          return;
        }
        if (match.status === "FINISHED") {
          ack?.({ ok: false, error: "Match sudah selesai, tidak bisa ubah round" });
          return;
        }

        const round = await prisma.round.findUnique({ where: { id: roundId } });
        if (!round) {
          ack?.({ ok: false, error: "Round tidak ditemukan" });
          return;
        }

        if (!ALLOWED_FROM[action].includes(round.status)) {
          ack?.({
            ok: false,
            error: `Tidak bisa ${action} round dari status ${round.status}`,
          });
          return;
        }

        const statusMap = { start: "ONGOING", pause: "PAUSED", end: "FINISHED" } as const;
        const data: any = { status: statusMap[action] };

        // startedAt cuma di-set sekali (pertama kali PENDING -> ONGOING).
        // Kalau resume dari PAUSED, startedAt lama dipertahankan, gak di-reset.
        if (action === "start" && !round.startedAt) data.startedAt = new Date();
        if (action === "pause") data.pausedAt = new Date();
        if (action === "end") data.endedAt = new Date();

        const updated = await prisma.round.update({ where: { id: roundId }, data });

        await writeAudit({
          matchId, actorRole: role, actorPairingId: pairingId,
          action: `ROUND_${action.toUpperCase()}`, payload: { roundId },
        });

        ack?.({ ok: true, round: updated });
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

        const match = await prisma.match.findUnique({ where: { id: matchId } });
        if (!match) {
          ack?.({ ok: false, error: "Match tidak ditemukan" });
          return;
        }
        if (match.status === "FINISHED") {
          ack?.({ ok: false, error: "Match sudah selesai, tidak bisa kasih foul" });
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
          matchId, actorRole: role, actorPairingId: pairingId,
          action: "FOUL_ISSUE", payload: { corner, type, note },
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

        const current = await prisma.match.findUnique({ where: { id: matchId } });
        if (!current) {
          ack?.({ ok: false, error: "Match tidak ditemukan" });
          return;
        }
        if (current.status === "FINISHED") {
          ack?.({ ok: false, error: "Match sudah di-finish sebelumnya" });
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
          matchId, actorRole: role, actorPairingId: pairingId,
          action: "MATCH_FINISH", payload: { winner },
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
