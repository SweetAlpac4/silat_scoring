import { createHash, timingSafeEqual } from "crypto";
import { RequestHandler } from "express";

const password = process.env.ADMIN_PASSWORD;
const hosted = Boolean(process.env.VERCEL);
const digest = (value: string) => createHash("sha256").update(value).digest();

export const requireAdmin: RequestHandler = (req, res, next) => {
  const publicRoute = req.path === "/health" || req.path === "/juri" || req.path === "/layar"
    || req.path.startsWith("/scoring/") || req.path.startsWith("/socket.io/")
    || (req.method === "GET" && req.path.startsWith("/uploads/"))
    || (req.method === "POST" && req.path === "/pairing/claim");
  if (publicRoute || (!hosted && !password)) {
    next();
    return;
  }

  res.set("Cache-Control", "private, no-store");
  if (hosted && (!password || !process.env.JWT_SECRET || !process.env.DATABASE_URL)) {
    res.status(503).json({ error: "Konfigurasi server belum lengkap." });
    return;
  }

  const credential = req.get("authorization")?.match(/^Basic ([A-Za-z0-9+/]+=*)$/i)?.[1];
  const actual = credential ? Buffer.from(credential, "base64").toString("utf8") : "";
  if (!timingSafeEqual(digest(actual), digest(`admin:${password}`))) {
    res.set("WWW-Authenticate", 'Basic realm="Silat Scoring", charset="UTF-8"');
    res.status(401).json({ error: "Masuk dengan akun admin." });
    return;
  }
  if (req.get("Sec-Fetch-Site") === "cross-site" || req.get("Sec-Fetch-Site") === "same-site") {
    res.status(403).json({ error: "Akses lintas origin ditolak." });
    return;
  }

  next();
};
