import { Router } from "express";
import { prisma } from "../lib/prisma";

export const rulesRouter = Router();

rulesRouter.get("/", async (req, res) => {
  const { tournamentId } = req.query;
  const rules = await prisma.scoringRuleSet.findMany({
    where: tournamentId ? { tournamentId: String(tournamentId) } : undefined,
  });
  res.json(rules);
});

rulesRouter.post("/", async (req, res) => {
  const {
    tournamentId,
    name,
    pukulanPoints,
    tendanganPoints,
    jatuhanPoints,
    kuncianPoints,
    aggregation,
  } = req.body;

  if (!tournamentId || !name) {
    return res.status(400).json({ error: "tournamentId dan name wajib diisi" });
  }

  const rule = await prisma.scoringRuleSet.create({
    data: {
      tournamentId,
      name,
      pukulanPoints,
      tendanganPoints,
      jatuhanPoints,
      kuncianPoints,
      aggregation,
    },
  });
  res.status(201).json(rule);
});

rulesRouter.patch("/:id", async (req, res) => {
  const rule = await prisma.scoringRuleSet.update({
    where: { id: req.params.id },
    data: req.body,
  });
  res.json(rule);
});
