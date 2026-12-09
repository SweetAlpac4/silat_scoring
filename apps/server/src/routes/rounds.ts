import { Router } from "express";
import { prisma } from "../lib/prisma";

export const roundsRouter = Router();

// GET /rounds?matchId=xxx
roundsRouter.get("/", async (req, res) => {
  const { matchId } = req.query;
  const rounds = await prisma.round.findMany({
    where: matchId ? { matchId: String(matchId) } : undefined,
    orderBy: { number: "asc" },
  });
  res.json(rounds);
});

// POST /rounds  { matchId, number, durationSeconds? }
roundsRouter.post("/", async (req, res) => {
  const { matchId, number, durationSeconds } = req.body;
  if (!matchId || !Number.isInteger(number) || number < 1 ||
      (durationSeconds !== undefined && (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 3600))) {
    res.status(400).json({ error: "Isi pertandingan, nomor babak positif, dan durasi 1–3600 detik" });
    return;
  }

  const round = await prisma.round.create({
    data: { matchId, number, durationSeconds },
  });
  res.status(201).json(round);
  void req.app.locals.publishState?.(matchId);
});

export default roundsRouter;
