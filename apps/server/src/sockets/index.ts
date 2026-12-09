import { Prisma } from "@prisma/client";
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

// Aturan transisi round yang valid — dari status apa, boleh pindah ke aksi apa.
// Ini yang bikin server "nolak" tombol yang dipencet di kondisi gak masuk akal,
// bukan cuma nurut apapun yang dikirim client.
const ALLOWED_FROM: Record<"start" | "pause" | "end", Array<"PENDING" | "ONGOING" | "PAUSED" | "FINISHED">> = {
  start: ["PENDING", "PAUSED"],
  pause: ["ONGOING"],
  end: ["ONGOING", "PAUSED"],
};

async function lockMatch(tx: Prisma.TransactionClient, matchId: string) {
  await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
}

export function setupSocket(io: Server) {
  // Keep snapshots in emission order when judges submit at the same time.
  const pendingSnapshots = new Map<string, Promise<void>>();
  const hosted = Boolean(process.env.VERCEL);
  const lastSnapshots = new Map<string, string>();
  const observedMatches = new Set<string>();
  let refreshTimer: ReturnType<typeof setInterval> | undefined;

  function publishState(matchId: string, target = matchRoom(matchId), onlyChanges = false) {
    const priorSnapshot = pendingSnapshots.get(matchId) ?? Promise.resolve();
    const snapshot = priorSnapshot.then(async () => {
      const state = await getMatchState(matchId);
      if (!state) return;
      if (hosted && target === matchRoom(matchId) && observedMatches.has(matchId)) {
        const { serverTime: _serverTime, ...data } = state;
        const snapshot = JSON.stringify(data);
        if (onlyChanges && lastSnapshots.get(matchId) === snapshot) return;
        lastSnapshots.set(matchId, snapshot);
      }
      io.to(target).emit("state:update", state);
    }).catch((err) => console.error("[state:update]", err));

    pendingSnapshots.set(matchId, snapshot);
    return snapshot.finally(() => {
      if (pendingSnapshots.get(matchId) === snapshot) pendingSnapshots.delete(matchId);
    });
  }

  function observeMatch(matchId: string) {
    if (!hosted) return;
    observedMatches.add(matchId);
    refreshTimer ??= setInterval(() => {
      for (const id of observedMatches) {
        if (!pendingSnapshots.has(id)) void publishState(id, matchRoom(id), true);
      }
    }, 1200);
  }

  function stopObserving(matchId: string) {
    if (!hosted || io.sockets.adapter.rooms.has(matchRoom(matchId))) return;
    lastSnapshots.delete(matchId);
    observedMatches.delete(matchId);
    if (observedMatches.size === 0) {
      clearInterval(refreshTimer);
      refreshTimer = undefined;
    }
  }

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

    try {
      const pairing = await prisma.devicePairing.findUnique({ where: { id: payload.pairingId } });
      if (!pairing?.isActive) {
        next(new Error("Pairing tidak aktif"));
        return;
      }

      (socket as AuthedSocket).data.pairing = payload;
      next();
    } catch (error) {
      console.error("[pairing:connect]", error);
      next(new Error("Server gagal memeriksa pairing"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const s = socket as AuthedSocket;
    const { matchId, role, pairingId, judgeNumber } = s.data.pairing;

    s.join([matchRoom(matchId), `pairing:${pairingId}`]);
    observeMatch(matchId);
    if (hosted) {
      s.use(async (_packet, next) => {
        try {
          const active = await prisma.devicePairing.findFirst({
            where: { id: pairingId, isActive: true },
            select: { id: true },
          });
          if (!active) {
            s.disconnect(true);
            return;
          }
          next();
        } catch (error) {
          console.error("[pairing:check]", error);
          next(new Error("Server gagal memeriksa pairing"));
        }
      });
      s.on("error", (error) => console.error("[socket]", error));
    }
    console.log(`[socket] ${role}${judgeNumber ? " #" + judgeNumber : ""} connect ke match ${matchId}`);

    void publishState(matchId, s.id);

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
          if (existing.devicePairingId !== pairingId || existing.matchId !== matchId) {
            ack?.({ ok: false, error: "ID pengiriman sudah dipakai" });
            return;
          }
          ack?.({ ok: true, scoreEvent: existing, duplicate: true });
          return;
        }

        const result = await prisma.$transaction(async (tx) => {
          await lockMatch(tx, matchId);
          const match = await tx.match.findUnique({
            where: { id: matchId },
            include: { ruleSet: true },
          });
          if (!match) return { ok: false, error: "Pertandingan tidak ditemukan" };
          if (match.status === "FINISHED") return { ok: false, error: "Pertandingan sudah selesai" };

          const round = await tx.round.findFirst({ where: { id: roundId, matchId } });
          if (!round) return { ok: false, error: "Babak tidak ditemukan" };
          if (round.status !== "ONGOING") return { ok: false, error: "Babak belum berjalan" };

          const points = calculatePoints(technique, match.ruleSet);
          const scoreEvent = await tx.scoreEvent.create({
            data: { matchId, roundId, devicePairingId: pairingId, corner, technique, points, clientEventId },
          });
          return { ok: true, scoreEvent };
        });
        ack?.(result);
        if (!result.ok) return;
        await publishState(matchId);
      } catch (err: any) {
        if (err?.code === "P2002") {
          const existing = await prisma.scoreEvent.findUnique({
            where: { clientEventId: payload?.clientEventId },
          });
          if (existing?.devicePairingId !== pairingId || existing.matchId !== matchId) {
            ack?.({ ok: false, error: "ID pengiriman sudah dipakai" });
            return;
          }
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

        const scoreEvent = await prisma.$transaction(async (tx) => {
          const result = await tx.scoreEvent.update({
            where: { id: scoreEventId, matchId, isVoided: false },
            data: { isVoided: true, voidedAt: new Date(), voidedReason: reason },
          });
          await writeAudit({
            matchId, actorRole: role, actorPairingId: pairingId,
            action: "SCORE_VOID", payload: { scoreEventId, reason },
          }, tx);
          return result;
        });

        ack?.({ ok: true, scoreEvent });
        await publishState(matchId);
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
        if (role !== "REFEREE" && role !== "ADMIN") {
          ack?.({ ok: false, error: "Hanya admin atau wasit yang boleh mengontrol babak" });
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
        if (!round || round.matchId !== matchId) {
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
        const now = new Date();
        const elapsedMilliseconds = round.resumedAt
          ? Math.min(round.durationSeconds * 1000,
            round.elapsedMilliseconds + Math.max(0, now.getTime() - round.resumedAt.getTime()))
          : round.elapsedMilliseconds;

        const updated = await prisma.$transaction(async (tx) => {
          // Serializes round changes for the same match across devices.
          await lockMatch(tx, matchId);
          const current = await tx.match.findUniqueOrThrow({ where: { id: matchId } });
          if (current.status === "FINISHED") return null;
          const byNumber = { number: "asc" } as const;
          const active = await tx.round.findFirst({
            where: { matchId, status: { in: ["ONGOING", "PAUSED"] } },
            orderBy: byNumber,
          });
          const currentRound = active ?? await tx.round.findFirst({
            where: { matchId, status: "PENDING" },
            orderBy: byNumber,
          });
          if (!currentRound || currentRound.id !== roundId || currentRound.status !== round.status) return null;

          const result = await tx.round.update({
            where: { id: roundId, status: round.status },
            data: {
              status: statusMap[action],
              startedAt: action === "start" ? round.startedAt ?? now : undefined,
              resumedAt: action === "start" ? now : null,
              elapsedMilliseconds,
              pausedAt: action === "pause" ? now : undefined,
              endedAt: action === "end" ? now : undefined,
            },
          });
          await tx.match.update({
            where: { id: matchId },
            data: { status: action === "start" ? "ONGOING" : "PAUSED" },
          });
          await writeAudit({
            matchId, actorRole: role, actorPairingId: pairingId,
            action: `ROUND_${action.toUpperCase()}`, payload: { roundId },
          }, tx);
          return result;
        });
        if (!updated) {
          ack?.({ ok: false, error: "Kontrol hanya tersedia untuk babak aktif atau babak berikutnya" });
          return;
        }

        ack?.({ ok: true, round: updated });
        await publishState(matchId);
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
        if (roundId && !await prisma.round.findFirst({ where: { id: roundId, matchId } })) {
          ack?.({ ok: false, error: "Babak tidak ditemukan" });
          return;
        }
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
        await publishState(matchId);
      } catch (err) {
        console.error("[foul:issue] error:", err);
        ack?.({ ok: false, error: "Gagal mencatat foul" });
      }
    });

    // ---------------- match:finish (role: REFEREE) ----------------
    s.on("match:finish", async (payload, ack) => {
      try {
        if (role !== "REFEREE" && role !== "ADMIN") {
          ack?.({ ok: false, error: "Hanya admin atau wasit yang boleh menetapkan hasil" });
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

        const match = await prisma.$transaction(async (tx) => {
          await lockMatch(tx, matchId);
          const active = await tx.round.findFirst({
            where: { matchId, status: { in: ["ONGOING", "PAUSED"] } },
          });
          if (active) return null;
          const result = await tx.match.updateMany({
            where: { id: matchId, status: { not: "FINISHED" } },
            data: { status: "FINISHED", winner },
          });
          if (!result.count) return null;
          await writeAudit({
            matchId, actorRole: role, actorPairingId: pairingId,
            action: "MATCH_FINISH", payload: { winner },
          }, tx);
          return tx.match.findUniqueOrThrow({ where: { id: matchId } });
        });
        if (!match) {
          ack?.({ ok: false, error: "Akhiri babak aktif sebelum menetapkan hasil" });
          return;
        }

        ack?.({ ok: true, match });
        await publishState(matchId);
      } catch (err) {
        console.error("[match:finish] error:", err);
        ack?.({ ok: false, error: "Gagal finish match" });
      }
    });

    // ---------------- heartbeat (semua role) ----------------
    s.on("heartbeat", async () => {
      try {
        await prisma.devicePairing.update({
          where: { id: pairingId },
          data: { lastHeartbeatAt: new Date() },
        });
      } catch (error) {
        console.error("[heartbeat]", error);
      }
    });

    s.on("disconnect", () => {
      stopObserving(matchId);
      console.log(`[socket] ${role}${judgeNumber ? " #" + judgeNumber : ""} disconnect dari match ${matchId}`);
    });
  });
  return {
    publishState,
    disconnectPairing: (pairingId: string) => io.in(`pairing:${pairingId}`).disconnectSockets(true),
  };
}
