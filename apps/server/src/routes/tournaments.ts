import { Router } from "express";
import { prisma } from "../lib/prisma";

export const tournamentsRouter = Router();

tournamentsRouter.get("/", async (_req, res) => {
  const tournaments = await prisma.tournament.findMany({
    orderBy: { createdAt: "desc" },
  });
  res.json(tournaments);
});

tournamentsRouter.get("/:id", async (req, res) => {
  const tournament = await prisma.tournament.findUnique({
    where: { id: req.params.id },
    include: { athletes: true, matches: true, ruleSets: true },
  });
  if (!tournament) return res.status(404).json({ error: "Tournament tidak ditemukan" });
  res.json(tournament);
});

tournamentsRouter.post("/", async (req, res) => {
  const { name, location, startDate, endDate } = req.body;
  if (!name) return res.status(400).json({ error: "name wajib diisi" });

  const tournament = await prisma.tournament.create({
    data: {
      name,
      location,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    },
  });
  res.status(201).json(tournament);
});

tournamentsRouter.patch("/:id", async (req, res) => {
  const { name, location, startDate, endDate } = req.body;
  const tournament = await prisma.tournament.update({
    where: { id: req.params.id },
    data: {
      name,
      location,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    },
  });
  res.json(tournament);
});

tournamentsRouter.delete("/:id", async (req, res) => {
  await prisma.tournament.delete({ where: { id: req.params.id } });
  res.status(204).end();
});
