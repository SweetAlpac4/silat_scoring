import { Router } from "express";
import { prisma } from "../lib/prisma";

export const athletesRouter = Router();

// list atlet, bisa difilter per tournament: GET /athletes?tournamentId=xxx
athletesRouter.get("/", async (req, res) => {
  const { tournamentId } = req.query;
  const athletes = await prisma.athlete.findMany({
    where: tournamentId ? { tournamentId: String(tournamentId) } : undefined,
    orderBy: { createdAt: "desc" },
  });
  res.json(athletes);
});

athletesRouter.post("/", async (req, res) => {
  const { tournamentId, name, contingent } = req.body;
  if (!tournamentId || !name) {
    return res.status(400).json({ error: "tournamentId dan name wajib diisi" });
  }

  const athlete = await prisma.athlete.create({
    data: { tournamentId, name, contingent },
  });
  res.status(201).json(athlete);
});

athletesRouter.patch("/:id", async (req, res) => {
  const { name, contingent } = req.body;
  const athlete = await prisma.athlete.update({
    where: { id: req.params.id },
    data: { name, contingent },
  });
  res.json(athlete);
});

athletesRouter.delete("/:id", async (req, res) => {
  await prisma.athlete.delete({ where: { id: req.params.id } });
  res.status(204).end();
});
