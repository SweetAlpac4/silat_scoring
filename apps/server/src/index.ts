import express from "express";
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

const app = express();

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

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

// Socket.io butuh nempel ke http server "polos", bukan langsung ke app Express
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }, // longgar karena device (tablet/TV) connect dari IP LAN yang beda-beda
});
setupSocket(io);

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

httpServer.listen(PORT, () => {
  console.log(`Server + Socket.io jalan di http://localhost:${PORT}`);
});
