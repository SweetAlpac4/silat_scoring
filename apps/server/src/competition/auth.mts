import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { Request } from "express";
import { prisma } from "../lib/prisma.js";

function configureAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw Object.assign(new Error("Akun organizer belum dikonfigurasi."), { status: 503 });
  }
  const baseURL = process.env.BETTER_AUTH_URL;
  const deploymentHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter((host): host is string => Boolean(host));
  const origin = baseURL ?? (deploymentHosts.length
    ? { allowedHosts: deploymentHosts, protocol: "https" as const }
    : `http://localhost:${process.env.PORT ?? 4000}`);

  return betterAuth({
    appName: "SICOR",
    baseURL: origin,
    secret,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    rateLimit: { enabled: true, storage: "database" },
    advanced: {
      ipAddress: { ipAddressHeaders: [process.env.VERCEL ? "x-vercel-forwarded-for" : "x-sicor-client-ip"] },
    },
  });
}

let auth: ReturnType<typeof configureAuth> | undefined;
function getAuth() {
  return auth ??= configureAuth();
}

export function handleAuth(req: Request, res: Parameters<ReturnType<typeof toNodeHandler>>[1]) {
  if (!process.env.VERCEL) req.headers["x-sicor-client-ip"] = req.socket.remoteAddress;
  return toNodeHandler(getAuth())(req, res);
}

export function getOrganizer(req: Request) {
  return getAuth().api.getSession({ headers: fromNodeHeaders(req.headers) });
}
