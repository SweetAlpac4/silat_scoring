import { Router } from "express";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import { prisma } from "../lib/prisma";

export const themesRouter = Router();

// Simpen file ke folder uploads/, nama file di-random biar gak collision/overwrite
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(__dirname, "..", "..", "uploads")),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${crypto.randomBytes(8).toString("hex")}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB cukup buat background image
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error("Format file harus PNG, JPEG, atau WEBP"));
      return;
    }
    cb(null, true);
  },
});

// POST /themes/upload  (multipart/form-data, field name: "image")
// Balikin URL yang siap dipakai sebagai backgroundImageUrl
themesRouter.post("/upload", upload.single("image"), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "File image wajib diupload (field name: image)" });
    return;
  }
  const url = `/uploads/${req.file.filename}`;
  res.status(201).json({ url });
});

// GET /themes?tournamentId=xxx
themesRouter.get("/", async (req, res) => {
  const { tournamentId } = req.query;
  const themes = await prisma.displayTheme.findMany({
    where: tournamentId ? { tournamentId: String(tournamentId) } : undefined,
    orderBy: { createdAt: "desc" },
  });
  res.json(themes);
});

themesRouter.get("/:id", async (req, res) => {
  const theme = await prisma.displayTheme.findUnique({ where: { id: req.params.id } });
  if (!theme) {
    res.status(404).json({ error: "Tema tidak ditemukan" });
    return;
  }
  res.json(theme);
});

// POST /themes  { tournamentId, name, backgroundImageUrl?, primaryColor?, secondaryColor? }
themesRouter.post("/", async (req, res) => {
  const { tournamentId, name, backgroundImageUrl, primaryColor, secondaryColor } = req.body;
  if (!tournamentId || !name) {
    res.status(400).json({ error: "tournamentId dan name wajib diisi" });
    return;
  }
  const theme = await prisma.displayTheme.create({
    data: { tournamentId, name, backgroundImageUrl, primaryColor, secondaryColor },
  });
  res.status(201).json(theme);
});

themesRouter.patch("/:id", async (req, res) => {
  const theme = await prisma.displayTheme.update({
    where: { id: req.params.id },
    data: req.body,
  });
  res.json(theme);
});

// POST /themes/:id/activate — set tema ini aktif, matiin tema lain di tournament yang sama
// Ini yang dipanggil admin pas mau "ganti kostum" (misal dari netral ke tema 17 Agustus)
themesRouter.post("/:id/activate", async (req, res) => {
  const theme = await prisma.displayTheme.findUnique({ where: { id: req.params.id } });
  if (!theme) {
    res.status(404).json({ error: "Tema tidak ditemukan" });
    return;
  }

  await prisma.$transaction([
    prisma.displayTheme.updateMany({
      where: { tournamentId: theme.tournamentId },
      data: { isActive: false },
    }),
    prisma.displayTheme.update({
      where: { id: theme.id },
      data: { isActive: true },
    }),
  ]);

  res.json({ ...theme, isActive: true });
});

themesRouter.delete("/:id", async (req, res) => {
  await prisma.displayTheme.delete({ where: { id: req.params.id } });
  res.status(204).end();
});

export default themesRouter;
