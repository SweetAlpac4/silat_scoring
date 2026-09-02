import { prisma } from "../lib/prisma";
import { DeviceRole } from "@prisma/client";

export async function writeAudit(params: {
  matchId?: string;
  actorRole?: DeviceRole;
  actorPairingId?: string;
  action: string;
  payload?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      matchId: params.matchId,
      actorRole: params.actorRole,
      actorPairingId: params.actorPairingId,
      action: params.action,
      payload: params.payload as any,
    },
  });
}
