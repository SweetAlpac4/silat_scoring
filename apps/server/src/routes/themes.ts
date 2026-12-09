import { Router, Request } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma";

export const themesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
});

function imageType(buffer: Buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (buffer.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "image/jpeg";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

themesRouter.post("/upload", upload.single("image"), async (req, res) => {
  const contentType = req.file && imageType(req.file.buffer);
  if (!req.file || !contentType) {
    res.status(400).json({ error: "Unggah gambar PNG, JPEG, atau WEBP." });
    return;
  }
  const image = await prisma.themeImage.create({
    data: { contentType, bytes: new Uint8Array(req.file.buffer) },
    select: { id: true },
  });
  res.status(201).json({ url: `/uploads/${image.id}` });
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
  await publishTournamentTheme(req, theme.tournamentId);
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
  await publishTournamentTheme(req, theme.tournamentId);
});

themesRouter.delete("/:id", async (req, res) => {
  const theme = await prisma.displayTheme.delete({ where: { id: req.params.id } });
  res.status(204).end();
  if (theme.isActive) await publishTournamentTheme(req, theme.tournamentId);
});

async function publishTournamentTheme(req: Request, tournamentId: string) {
  try {
    const matches = await prisma.match.findMany({ where: { tournamentId }, select: { id: true } });
    await Promise.all(matches.map(({ id }) => req.app.locals.publishState?.(id)));
  } catch (error) {
    console.error("[theme:update]", error);
  }
}

export default themesRouter;
