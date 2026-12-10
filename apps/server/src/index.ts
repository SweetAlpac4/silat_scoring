import express, { ErrorRequestHandler } from "express";
import cors from "cors";
import path from "path";
import http from "http";
import { Server } from "socket.io";
import "dotenv/config";

import { tournamentsRouter } from "./routes/tournaments";
import { athletesRouter } from "./routes/athletes";
import { rulesRouter } from "./routes/rules";
import { matchesRouter } from "./routes/matches";
import { pairingRouter } from "./routes/pairing";
import { themesRouter } from "./routes/themes";
import { roundsRouter } from "./routes/rounds";
import { setupSocket } from "./sockets";
import { competitionRouter } from "./competition/routes";
import { sicorRouter } from "./routes/sicor";
import { requireAdmin } from "./middleware/admin";
import { prisma } from "./lib/prisma";

const app = express();

if (!process.env.VERCEL && !process.env.ADMIN_PASSWORD) app.use(cors());
const webPath = path.join(__dirname, "..", "public");
app.get(["/", "/workspace", "/workspace/:id", "/gabung", "/nilai/:id", "/skor/:key", "/skor/monitor/:competitionId/:screenId"], (_req, res) => {
  res.set("Referrer-Policy", "no-referrer");
  res.sendFile(path.join(webPath, "index.html"));
});
app.get(["/sicor", "/admin", "/juri", "/layar"], (_req, res) => {
  res.sendFile(path.join(webPath, "sicor.html"));
});
app.use(express.static(webPath, { index: false }));
app.all("/api/auth/*path", async (req, res) => {
  const { handleAuth } = await import("./competition/auth.mjs");
  await handleAuth(req, res);
});
app.use("/api/competitions", express.json({ limit: "16kb" }), competitionRouter);
app.use("/api", express.json({ limit: "16kb" }), sicorRouter);

app.use(requireAdmin);
app.use(express.json());
app.get("/uploads/:id", async (req, res, next) => {
  if (!/^c[a-z0-9]{24}$/.test(req.params.id)) {
    next();
    return;
  }
  const image = await prisma.themeImage.findUnique({ where: { id: req.params.id } });
  if (!image) {
    res.sendStatus(404);
    return;
  }
  res.set("Cache-Control", "public, max-age=86400")
    .set("X-Content-Type-Options", "nosniff")
    .type(image.contentType)
    .send(Buffer.from(image.bytes));
});
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads"), {
  setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
}));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/tournaments", tournamentsRouter);
app.use("/athletes", athletesRouter);
app.use("/rules", rulesRouter);
app.use("/matches", matchesRouter);
app.use("/pairing", pairingRouter);
app.use("/themes", themesRouter);
app.use("/rounds", roundsRouter);

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error.code === "P2002") {
    res.status(409).json({ error: "Data dengan nomor atau identitas ini sudah ada." });
    return;
  }
  if (error.code === "P2025") {
    res.status(404).json({ error: "Data tidak ditemukan." });
    return;
  }
  if (error.code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ error: "Ukuran gambar maksimal 4 MB." });
    return;
  }
  if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Terjadi kesalahan pada server." });
};
app.use(handleError);

// Socket.io butuh nempel ke http server "polos", bukan langsung ke app Express
export const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }, // longgar karena device (tablet/TV) connect dari IP LAN yang beda-beda
});
const { publishState, disconnectPairing } = setupSocket(io);
app.locals.publishState = publishState;
app.locals.disconnectPairing = disconnectPairing;

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

if (!process.env.VERCEL && require.main === module) {
  httpServer.listen(PORT, () => {
    console.log(`Server + Socket.io jalan di http://localhost:${PORT}`);
  });
}
