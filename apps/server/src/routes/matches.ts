import { Router } from "express";
import { prisma } from "../lib/prisma";
import { getMatchState } from "../services/match-state";

export const matchesRouter = Router();

matchesRouter.get("/", async (req, res) => {
  const { tournamentId } = req.query;
  const matches = await prisma.match.findMany({
    where: tournamentId ? { tournamentId: String(tournamentId) } : undefined,
    include: { redAthlete: true, blueAthlete: true, ruleSet: true },
    orderBy: { createdAt: "desc" },
  });
  res.json(matches);
});

matchesRouter.get("/:id", async (req, res) => {
  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
    include: { redAthlete: true, blueAthlete: true, ruleSet: true, rounds: true },
  });
  if (!match) {
    res.status(404).json({ error: "Match tidak ditemukan" });
    return;
  }
  res.json(match);
});

matchesRouter.get("/:id/state", async (req, res) => {
  const state = await getMatchState(req.params.id);
  if (!state) {
    res.status(404).json({ error: "Match tidak ditemukan" });
    return;
  }
  res.json(state);
});

matchesRouter.post("/", async (req, res) => {
  const { tournamentId, category, redAthleteId, blueAthleteId, ruleSetId } = req.body;

  if (!tournamentId || !category || !redAthleteId || !blueAthleteId || !ruleSetId) {
    res.status(400).json({
      error: "tournamentId, category, redAthleteId, blueAthleteId, ruleSetId wajib diisi",
    });
    return;
  }

  if (redAthleteId === blueAthleteId) {
    res.status(400).json({ error: "redAthleteId dan blueAthleteId tidak boleh sama" });
    return;
  }

  const match = await prisma.match.create({
    data: { tournamentId, category, redAthleteId, blueAthleteId, ruleSetId },
  });

  res.status(201).json(match);
});

matchesRouter.patch("/:id", async (req, res) => {
  const { category, status, winner } = req.body;
  const match = await prisma.match.update({
    where: { id: req.params.id },
    data: { category, status, winner },
  });
  res.json(match);
});

matchesRouter.delete("/:id", async (req, res) => {
  await prisma.match.delete({ where: { id: req.params.id } });
  res.status(204).end();
});

export default matchesRouter;
