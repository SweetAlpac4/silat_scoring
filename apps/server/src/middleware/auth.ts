import { Request, Response, NextFunction } from "express";
import { verifyPairingJwt, PairingJwtPayload } from "../services/pairing";
import { prisma } from "../lib/prisma";

// Extend Express Request biar bisa nempelin data pairing yang udah diverifikasi
declare global {
  namespace Express {
    interface Request {
      pairing?: PairingJwtPayload;
    }
  }
}

// Middleware REST: cek Authorization: Bearer <jwt>
export async function requirePairingAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Token tidak ada" });
    return;
  }

  const token = header.slice("Bearer ".length);

  let payload: PairingJwtPayload;
  try {
    payload = verifyPairingJwt(token);
  } catch {
    res.status(401).json({ error: "Token invalid atau kadaluarsa" });
    return;
  }

  // Cek DevicePairing masih aktif di DB — ini yang bikin admin bisa revoke device kapan aja
  const pairing = await prisma.devicePairing.findUnique({ where: { id: payload.pairingId } });
  if (!pairing || !pairing.isActive) {
    res.status(401).json({ error: "Pairing tidak aktif, minta admin pairing ulang" });
    return;
  }

  req.pairing = payload;
  next();
}
