import crypto from "crypto";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-jangan-dipakai-production";

// Token buat QR code — one-time claim, jadi cukup random string biasa
export function generatePairingToken(): string {
  return crypto.randomBytes(16).toString("hex");
}

export interface PairingJwtPayload {
  pairingId: string;
  matchId: string;
  role: "ADMIN" | "JUDGE" | "REFEREE" | "DISPLAY";
  judgeNumber?: number | null;
}

// JWT ini yang dipegang tablet setelah claim, dipakai buat auth socket & REST selanjutnya
export function signPairingJwt(payload: PairingJwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "12h" });
}

export function verifyPairingJwt(token: string): PairingJwtPayload {
  return jwt.verify(token, JWT_SECRET) as PairingJwtPayload;
}
