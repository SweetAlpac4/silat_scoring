import { prisma } from "../lib/prisma";
import { DeviceRole, Prisma } from "@prisma/client";

export async function writeAudit(params: {
  matchId?: string;
  actorRole?: DeviceRole;
  actorPairingId?: string;
  action: string;
  payload?: Record<string, unknown>;
}, db: Pick<Prisma.TransactionClient, "auditLog"> = prisma) {
  await db.auditLog.create({
    data: {
      matchId: params.matchId,
      actorRole: params.actorRole,
      actorPairingId: params.actorPairingId,
      action: params.action,
      payload: params.payload as Prisma.InputJsonObject | undefined,
    },
  });
}
