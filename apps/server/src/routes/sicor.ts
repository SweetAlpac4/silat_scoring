import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import { Prisma, SicorArena } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../lib/prisma";
import { exportSicorWorkbook } from "../services/sicor-export";
import {
  command, fields, Match, phaseAt, Problem, requireMatch, ScoreEvent, submission, timeLeft, totals,
} from "../sicor/domain";

export const sicorRouter = Router();
const arenaId = 1;
type Role = "admin" | number | null;

const keyHash = (value: string) => createHash("sha256").update(value).digest();

function matchesKey(input: string, key: string) {
  return timingSafeEqual(keyHash(input), keyHash(key));
}

function adminKey(input: string) {
  const configured = process.env.ADMIN_PASSWORD;
  return Boolean(configured && matchesKey(input, configured));
}

function seatFor(input: string, requestedSeat: string | undefined, arena: SicorArena) {
  const issuedSeat = arena.judgeKeys.findIndex((key) => matchesKey(input, key)) + 1;
  if (issuedSeat) return issuedSeat;
  if (process.env.SICOR_SHARED_JUDGE_CODE !== "1" || !adminKey(input) || !/^[1-4]$/.test(requestedSeat ?? "")) {
    return 0;
  }
  return Number(requestedSeat);
}

function localAddresses() {
  if (process.env.VERCEL) return [];
  const addresses = [process.env.SICOR_LAN_IP ?? ""];
  for (const network of Object.values(networkInterfaces())) {
    addresses.push(...(network ?? []).filter(({ internal, family }) => !internal && family === "IPv4").map(({ address }) => address));
  }
  return [...new Set(addresses.filter((address) => isIPv4(address)))];
}

const asMatch = (value: NonNullable<Prisma.JsonValue>) => value as unknown as Match;
const asEvent = (value: Prisma.JsonValue) => value as unknown as ScoreEvent;

async function ensureArena() {
  const stored = await prisma.sicorArena.findUnique({ where: { id: arenaId } });
  if (stored) return stored;
  await prisma.sicorArena.createMany({
    data: {
      id: arenaId,
      judgeKeys: Array.from({ length: 4 }, () => randomBytes(18).toString("base64url")),
    },
    skipDuplicates: true,
  });
  return prisma.sicorArena.findUniqueOrThrow({ where: { id: arenaId } });
}

async function eventsFor(db: Prisma.TransactionClient, matchId: string) {
  const rows = await db.sicorScoreEvent.findMany({ where: { matchId }, orderBy: { ordinal: "asc" } });
  return rows.map(({ event }) => asEvent(event));
}

async function archivedMatches(db: Prisma.TransactionClient) {
  const history = await db.sicorResult.findMany({ orderBy: [{ finishedAt: "desc" }, { id: "desc" }] });
  return history.flatMap(({ match }) => {
    if (match === null || (match as Prisma.JsonObject).legacySample === true) return [];
    return [asMatch(match)];
  });
}

async function saveEvents(db: Prisma.TransactionClient, updates: ScoreEvent[]) {
  for (const event of updates) {
    await db.sicorScoreEvent.upsert({
      where: { id: event.id },
      create: { id: event.id, matchId: event.matchId, event },
      update: { event },
    });
  }
}

async function lockArena(db: Prisma.TransactionClient) {
  // Judge inputs and commands use the same lock so consensus and finalization are atomic.
  await db.$queryRaw`SELECT id FROM "SicorArena" WHERE id = ${arenaId} FOR UPDATE`;
  return db.sicorArena.findUniqueOrThrow({ where: { id: arenaId } });
}

async function snapshot(role: Role) {
  return prisma.$transaction(async (db) => {
    const arena = await db.sicorArena.findUniqueOrThrow({ where: { id: arenaId } });
    return buildSnapshot(db, arena, role);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

async function buildSnapshot(db: Prisma.TransactionClient, arena: SicorArena, role: Role) {
  const match = arena.match === null ? null : asMatch(arena.match);
  const events = match ? await eventsFor(db, match.id) : [];
  const now = Date.now();
  const base = {
    now,
    match: match === null ? null : {
      ...match, deadline: undefined, judgeNames: role === "admin" ? match.judgeNames : undefined,
      remaining: timeLeft(match, now), phase: phaseAt(match, now),
    },
    score: match === null ? null : totals(events),
  };
  if (role === "admin") {
    const [presence, history] = await Promise.all([
      db.sicorJudgePresence.findMany(),
      archivedMatches(db),
    ]);
    return {
      ...base,
      events: events.reverse(),
      lanAddresses: localAddresses(),
      devices: arena.judgeKeys.slice(0, match?.judges ?? 0).map((key, index) => ({
        seat: index + 1,
        key,
        name: match?.judgeNames?.[index],
        connected: presence.some(({ seat, lastSeenAt }) => seat === index + 1 && now - lastSeenAt.getTime() < 4500),
      })),
      history,
    };
  }
  if (typeof role === "number") {
    return {
      ...base, seat: role, judgeName: match?.judgeNames?.[role - 1],
      events: events.filter((event) => event.seat === role).slice(-30).reverse(),
    };
  }
  return base;
}

sicorRouter.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

sicorRouter.get("/state", async (req, res) => {
  const view = req.get("x-sicor-view");
  const key = req.get("x-sicor-key") ?? "";
  if (view === "admin" && !adminKey(key)) throw new Problem(401, "Kode akses tidak cocok.");

  const arena = await ensureArena();
  let role: Role = view === "admin" ? "admin" : null;
  if (view === "judge") {
    const seat = seatFor(key, req.get("x-sicor-seat"), arena);
    if (!seat) throw new Problem(401, "Kode akses tidak cocok.");
    const now = new Date();
    await prisma.$executeRaw`
      INSERT INTO "SicorJudgePresence" ("seat", "lastSeenAt") VALUES (${seat}, ${now})
      ON CONFLICT ("seat") DO UPDATE SET "lastSeenAt" = EXCLUDED."lastSeenAt"
      WHERE "SicorJudgePresence"."lastSeenAt" < EXCLUDED."lastSeenAt" - INTERVAL '1 second'
    `;
    role = seat;
  }
  res.json(await snapshot(role));
});

sicorRouter.get("/export/xlsx", async (req, res) => {
  if (!adminKey(req.get("x-sicor-key") ?? "")) throw new Problem(401, "Kode admin diperlukan.");
  await ensureArena();
  const data = await prisma.$transaction(async (db) => {
    const arena = await db.sicorArena.findUniqueOrThrow({ where: { id: arenaId } });
    const matches = await archivedMatches(db);
    if (arena.match !== null && (arena.match as Prisma.JsonObject).legacySample !== true) {
      const active = asMatch(arena.match);
      if (!matches.some(({ id }) => id === active.id)) matches.unshift(active);
    }
    const rows = await db.sicorScoreEvent.findMany({
      where: { matchId: { in: matches.map(({ id }) => id) } },
      orderBy: { ordinal: "asc" },
    });
    return { matches, events: rows.map(({ event }) => asEvent(event)) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  const workbook = await exportSicorWorkbook(data.matches, data.events);
  res.attachment("hasil-sicor.xlsx")
    .type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    .send(workbook);
});

sicorRouter.post("/score", async (req, res) => {
  const key = req.get("x-sicor-key");
  if (!key) throw new Problem(401, "Kode juri diperlukan.");
  const input = fields(req.body);
  const { id } = input;
  if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    throw new Problem(400, "Identitas input tidak valid.");
  }

  const initial = await ensureArena();
  const seat = seatFor(key, req.get("x-sicor-seat"), initial);
  if (!seat) throw new Problem(401, "Kode juri diperlukan.");
  const event = await prisma.$transaction(async (db) => {
    const arena = await lockArena(db);
    const duplicate = await db.sicorScoreEvent.findUnique({ where: { id } });
    if (duplicate) {
      const existing = asEvent(duplicate.event);
      if (existing.seat !== seat || existing.matchId !== input.matchId) throw new Problem(409, "Identitas input sudah dipakai.");
      return existing;
    }

    const match = arena.match === null ? null : asMatch(arena.match);
    requireMatch(match, input.matchId);
    const events = await eventsFor(db, match.id);
    const result = submission(match, events, input, id, seat, Date.now());
    await saveEvents(db, result.updates);
    return result.event;
  });
  res.json({ event });
});

sicorRouter.post("/admin", async (req, res) => {
  if (!adminKey(req.get("x-sicor-key") ?? "")) throw new Problem(401, "Kode admin diperlukan.");
  const input = fields(req.body);
  await ensureArena();
  await prisma.$transaction(async (db) => {
    const current = await lockArena(db);
    const match = current.match === null ? null : asMatch(current.match);
    const events = match ? await eventsFor(db, match.id) : [];
    const result = command(match, events, input, Date.now());
    await saveEvents(db, result.updates);
    if (result.archive && result.match.result) {
      await db.sicorResult.create({
        data: { id: result.match.id, match: result.match, finishedAt: new Date(result.match.result.at) },
      });
    }
    await db.sicorArena.update({ where: { id: arenaId }, data: { match: result.match } });
  });
  res.json(await snapshot("admin"));
});
