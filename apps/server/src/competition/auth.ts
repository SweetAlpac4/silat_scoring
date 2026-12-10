import type { Request, Response } from "express";
import { prisma } from "../lib/prisma";

async function configureAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw Object.assign(new Error("Akun organizer belum dikonfigurasi."), { status: 503 });
  }
  const baseURL = process.env.BETTER_AUTH_URL;
  const deploymentHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter((host): host is string => Boolean(host));
  const origin = baseURL ?? (deploymentHosts.length
    ? { allowedHosts: deploymentHosts, protocol: "https" as const }
    : `http://localhost:${process.env.PORT ?? 4000}`);

  const [{ betterAuth }, { prismaAdapter }, { fromNodeHeaders, toNodeHandler }] = await Promise.all([
    import("better-auth"),
    import("better-auth/adapters/prisma"),
    import("better-auth/node"),
  ]);
  const auth = betterAuth({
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

  return {
    handle: toNodeHandler(auth),
    session: (req: Request) => auth.api.getSession({ headers: fromNodeHeaders(req.headers) }),
  };
}

let auth: ReturnType<typeof configureAuth> | undefined;
function getAuth() {
  return auth ??= configureAuth();
}

export async function handleAuth(req: Request, res: Response) {
  if (!process.env.VERCEL) req.headers["x-sicor-client-ip"] = req.socket.remoteAddress;
  return (await getAuth()).handle(req, res);
}

export async function getOrganizer(req: Request) {
  return (await getAuth()).session(req);
}
