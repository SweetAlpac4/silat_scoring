import { randomUUID } from "node:crypto";

export const actions = { ts: 10, st: 20, sk: 30, sj: 40, t1: -10, t2: -20, p1: -30, p2: -40 } as const;
type Action = keyof typeof actions;
type Side = "yellow" | "blue";
type Winner = Side | "draw";
type Phase = "ready" | "running" | "paused" | "elapsed" | "final";
type Config = ReturnType<typeof configFrom>;

export type Match = Config & {
  id: string;
  round: number;
  phase: Phase;
  remaining: number;
  deadline: number | null;
  run?: string;
  judgeNames?: string[];
  result: { winner: Winner; at: number; score: Record<Side, number> } | null;
};

export type ScoreEvent = {
  id: string;
  matchId: string;
  round: number;
  seat: number;
  judgeName?: string;
  side: Side;
  action: Action;
  points: number;
  at: number;
  status: "pending" | "approved" | "confirmed" | "rejected";
  reason: string;
  group?: string;
  run?: string;
};

export class Problem extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function fields(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Problem(400, "Format data tidak valid.");
  }
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, max = 80) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new Problem(400, "Lengkapi nama dan identitas partai.");
  }
  return value.trim();
}

function integer(value: unknown, from: number, to: number) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < from || value > to) {
    throw new Problem(400, `Masukkan bilangan dari ${from} sampai ${to}.`);
  }
  return value;
}

function judgeNamesFrom(value: unknown, count: number) {
  if (!Array.isArray(value) || value.length !== count) throw new Problem(400, "Jumlah posisi juri tidak sesuai.");
  return value.map((name: unknown) => {
    if (typeof name !== "string" || name.trim().length > 80) {
      throw new Problem(400, "Nama juri maksimal 80 karakter.");
    }
    return name.trim();
  });
}

function configFrom(value: unknown) {
  const input = fields(value);
  const athlete = (value: unknown) => {
    const { name, team } = fields(value);
    return { name: requiredString(name), team: requiredString(team) };
  };
  const { mode } = input;
  if (mode !== "consensus" && mode !== "review") throw new Problem(400, "Pilih cara pengesahan nilai.");
  return {
    title: requiredString(input.title),
    arena: requiredString(input.arena, 30),
    number: requiredString(input.number, 12),
    category: requiredString(input.category),
    yellow: athlete(input.yellow),
    blue: athlete(input.blue),
    duration: integer(input.duration, 15, 600),
    rounds: integer(input.rounds, 1, 5),
    judges: integer(input.judges, mode === "consensus" ? 2 : 1, 4),
    mode,
    window: integer(input.window, 1, 10),
  };
}

export function newMatch(config: Config): Match {
  return { ...config, id: randomUUID(), round: 1, phase: "ready", remaining: config.duration * 1000, deadline: null, result: null };
}

export function timeLeft(match: Match, now: number) {
  return match.deadline === null ? match.remaining : Math.max(0, match.deadline - now);
}

export function phaseAt(match: Match, now: number): Phase {
  return match.phase === "running" && timeLeft(match, now) === 0 ? "elapsed" : match.phase;
}

export function totals(events: ScoreEvent[]) {
  const score = { yellow: 0, blue: 0 };
  for (const event of events) {
    if (event.status === "approved") score[event.side] += event.points;
  }
  return score;
}

export function requireMatch(match: Match | null, matchId: unknown): asserts match is Match {
  if (!match || matchId !== match.id) throw new Problem(409, "Partai sudah berganti. Periksa partai di layar.");
}

export function submission(match: Match, events: ScoreEvent[], input: Record<string, unknown>, id: string, seat: number, now: number) {
  if (seat > match.judges) throw new Problem(403, "Posisi juri ini tidak aktif.");
  if (match.result) throw new Problem(409, "Partai sudah dikunci.");
  const { side, action } = input;
  if (side !== "yellow" && side !== "blue") throw new Problem(400, "Pilih sudut yang valid.");
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(actions, action)) {
    throw new Problem(400, "Jenis input tidak valid.");
  }
  const technique = action as Action;
  const round = integer(input.round, 1, match.round);
  const fresh = input.delayed === false && input.run === match.run && match.round === round && phaseAt(match, now) === "running";
  const event: ScoreEvent = {
    id, matchId: match.id, round, seat, judgeName: match.judgeNames?.[seat - 1] || undefined,
    side, action: technique, points: actions[technique], at: now,
    status: "pending",
    reason: fresh
      ? (match.mode === "consensus" ? "Menunggu pasangan" : "Tinjauan admin")
      : "Input tertunda atau babak berhenti",
    run: typeof input.run === "string" && input.run === match.run ? input.run : undefined,
  };
  const updates: ScoreEvent[] = [];
  if (fresh && match.mode === "consensus") {
    const recent = (other: ScoreEvent) => other.round === round && other.run === event.run
      && other.side === side && other.action === technique && now - other.at <= match.window * 1000;
    const newest = [...events].reverse();
    const group = newest.find((other) => other.status === "approved" && other.group && recent(other)
      && !events.some((member) => member.group === other.group && member.seat === seat));
    const peer = newest.find((other) => other.status === "pending"
      && other.reason === "Menunggu pasangan" && recent(other) && other.seat !== seat);
    if (group) {
      event.status = "confirmed";
      event.group = group.group;
      event.reason = "Menguatkan nilai yang sudah sah";
    } else if (peer) {
      event.status = "confirmed";
      event.group = peer.id;
      event.reason = "Disepakati 2 juri";
      updates.push({ ...peer, status: "approved", group: peer.id, reason: event.reason });
    }
  }
  updates.push(event);
  return { event, updates };
}

export function command(match: Match | null, events: ScoreEvent[], input: Record<string, unknown>, now: number) {
  if (!match && input.type === "new" && input.matchId === null) {
    return { match: newMatch(configFrom(input.config)), updates: [], archive: false };
  }
  requireMatch(match, input.matchId);
  const phase = phaseAt(match, now);
  const invalid = (message = "Perintah ini tidak tersedia pada status babak sekarang."): never => {
    throw new Problem(409, message);
  };
  if (match.result && input.type !== "new") invalid("Partai sudah dikunci.");
  const updates: ScoreEvent[] = [];
  switch (input.type) {
    case "configure":
      if (phase !== "ready" || match.round !== 1 || events.length) invalid();
      Object.assign(match, configFrom(input.config));
      if (match.judgeNames) match.judgeNames = match.judgeNames.slice(0, match.judges);
      match.remaining = match.duration * 1000;
      break;
    case "name-judges":
      match.judgeNames = judgeNamesFrom(input.names, match.judges);
      break;
    case "new":
      if (!match.result) invalid("Selesaikan partai aktif terlebih dahulu.");
      return { match: newMatch(configFrom(input.config)), updates, archive: false };
    case "start":
      if (phase !== "ready" && phase !== "paused") invalid();
      match.phase = "running";
      match.run = randomUUID();
      match.deadline = now + match.remaining;
      break;
    case "pause":
      if (phase !== "running") invalid();
      match.phase = "paused";
      match.remaining = timeLeft(match, now);
      match.deadline = null;
      break;
    case "next":
      if ((phase !== "paused" && phase !== "elapsed") || match.round >= match.rounds) invalid();
      match.round += 1;
      match.phase = "ready";
      match.remaining = match.duration * 1000;
      match.deadline = null;
      break;
    case "approve":
    case "reject": {
      const event = events.find(({ id }) => id === input.eventId);
      if (!event || event.status === "rejected" || (input.type === "approve" && event.status !== "pending")) {
        return invalid("Status input sudah berubah.");
      }
      if (input.type === "approve") {
        updates.push({ ...event, status: "approved", reason: "Disahkan admin" });
      } else {
        for (const item of events.filter((item) => item.id === event.id || (event.group && item.group === event.group))) {
          updates.push({ ...item, status: "rejected", reason: "Dibatalkan admin" });
        }
      }
      break;
    }
    case "finish": {
      if (phase !== "elapsed" && phase !== "paused") invalid();
      const { winner } = input;
      if (winner !== "yellow" && winner !== "blue" && winner !== "draw") throw new Problem(400, "Pilih hasil partai.");
      if (events.some(({ status }) => status === "pending")) invalid("Tinjau seluruh input yang masih menunggu.");
      match.result = { winner, at: now, score: totals(events) };
      match.remaining = timeLeft(match, now);
      match.phase = "final";
      match.deadline = null;
      break;
    }
    default:
      throw new Problem(400, "Perintah tidak dikenal.");
  }
  return { match, updates, archive: input.type === "finish" };
}
