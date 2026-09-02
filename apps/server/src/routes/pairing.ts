import { Router } from "express";
import { prisma } from "../lib/prisma";
import { generatePairingToken, signPairingJwt } from "../services/pairing";
import { DeviceRole } from "@prisma/client";

export const pairingRouter = Router();

// Admin generate token pairing baru -> nanti diubah jadi QR di frontend admin
// POST /pairing/generate  { matchId, role, judgeNumber?, deviceLabel? }
pairingRouter.post("/generate", async (req, res) => {
  const { matchId, role, judgeNumber, deviceLabel } = req.body;

  if (!matchId || !role) {
    res.status(400).json({ error: "matchId dan role wajib diisi" });
    return;
  }

  if (!Object.values(DeviceRole).includes(role)) {
    res.status(400).json({ error: `role harus salah satu dari: ${Object.values(DeviceRole).join(", ")}` });
    return;
  }

  if (role === "JUDGE" && !judgeNumber) {
    res.status(400).json({ error: "judgeNumber wajib diisi kalau role JUDGE" });
    return;
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: "Match tidak ditemukan" });
    return;
  }

  const pairing = await prisma.devicePairing.create({
    data: {
      matchId,
      role,
      judgeNumber: role === "JUDGE" ? judgeNumber : null,
      deviceLabel,
      pairingToken: generatePairingToken(),
    },
  });

  // pairingToken ini yang di-encode jadi QR oleh frontend admin
  res.status(201).json(pairing);
});

// Tablet scan QR -> claim token -> dapet JWT
// POST /pairing/claim  { pairingToken }
pairingRouter.post("/claim", async (req, res) => {
  const { pairingToken } = req.body;

  if (!pairingToken) {
    res.status(400).json({ error: "pairingToken wajib diisi" });
    return;
  }

  const pairing = await prisma.devicePairing.findUnique({ where: { pairingToken } });

  if (!pairing) {
    res.status(404).json({ error: "Token pairing tidak ditemukan" });
    return;
  }

  if (!pairing.isActive) {
    res.status(410).json({ error: "Token pairing sudah dinonaktifkan admin" });
    return;
  }

  // Reclaim diizinkan (misal tablet restart app) — token tetap sama, JWT di-reissue.
  // Kalau mau strict one-time-only, tinggal cek `pairing.claimedAt` di sini dan tolak kalau sudah pernah.
  const updated = await prisma.devicePairing.update({
    where: { id: pairing.id },
    data: { claimedAt: pairing.claimedAt ?? new Date() },
  });

  const token = signPairingJwt({
    pairingId: updated.id,
    matchId: updated.matchId,
    role: updated.role,
    judgeNumber: updated.judgeNumber,
  });

  res.json({
    token,
    role: updated.role,
    matchId: updated.matchId,
    judgeNumber: updated.judgeNumber,
    deviceLabel: updated.deviceLabel,
  });
});

// Admin monitoring: lihat semua device yang ke-pairing ke sebuah match
// GET /pairing?matchId=xxx
pairingRouter.get("/", async (req, res) => {
  const { matchId } = req.query;
  const pairings = await prisma.devicePairing.findMany({
    where: matchId ? { matchId: String(matchId) } : undefined,
    orderBy: { createdAt: "desc" },
  });
  res.json(pairings);
});

// Admin revoke device (misal tablet ilang / salah pairing)
// PATCH /pairing/:id  { isActive: false }
pairingRouter.patch("/:id", async (req, res) => {
  const { isActive, deviceLabel } = req.body;
  const pairing = await prisma.devicePairing.update({
    where: { id: req.params.id },
    data: { isActive, deviceLabel },
  });
  res.json(pairing);
});

export default pairingRouter;
