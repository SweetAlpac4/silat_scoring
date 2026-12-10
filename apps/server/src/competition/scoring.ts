import { randomUUID } from "node:crypto";
import type { MonitorSettings } from "./monitor";

const formats = ["rubric", "ranking", "match"] as const;
type Format = typeof formats[number];
type Criterion = { label: string; max: number; weight: number };
type Participant = { areaId?: string | null; id: string; name: string; team: string };
type Judge = { areaId?: string | null; id: string; name: string; token: string };
type Ballot = { judgeId: string; participantId: string; values: number[] };
type Fixture = { areaId?: string | null; id: string; label: string; home: string; away: string; scores: [number, number] | null };

export type CompetitionArea = { id: string; name: string };
export type CompetitionScreen = { id: string; name: string; areaIds: string[]; layout: "inherit" | "grid" | "list"; theme?: "inherit" | "light" | "dark"; columns: number };

export type CompetitionData = {
  areas?: CompetitionArea[];
  screens?: CompetitionScreen[];
  monitor?: MonitorSettings;
  criteria: Criterion[];
  direction: "highest" | "lowest";
  unit: string;
  participants: Participant[];
  judges: Judge[];
  ballots: Ballot[];
  measurements: Record<string, number>;
  fixtures: Fixture[];
};

export function requireInput(condition: unknown, message: string, status = 422): asserts condition {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function readText(value: unknown, max: number, label: string, optional = false) {
  if (optional && value === undefined) return "";
  requireInput(typeof value === "string", `${label} harus berupa teks.`);
  const clean = value.trim();
  requireInput(optional || clean.length > 0, `${label} wajib diisi.`);
  requireInput(clean.length <= max, `${label} maksimal ${max} karakter.`);
  return clean;
}

export function areaIdFor(data: CompetitionData, id: unknown) {
  if (id === undefined || id === null || id === "") return null;
  const area = data.areas?.find(item => item.id === id);
  requireInput(area, "Lapangan atau kelompok tidak ditemukan.");
  return area.id;
}

export function judgeCanScore(judge: Judge, participant: Participant) {
  return !judge.areaId || judge.areaId === participant.areaId;
}

function number(value: unknown, max: number, min = 0) {
  requireInput(typeof value === "number" && Number.isFinite(value) && value >= min && value <= max && Math.abs(value * 1000 - Math.round(value * 1000)) < 0.000001, `Masukkan angka ${min}–${max} dengan maksimal 3 desimal.`);
  return value;
}

export function createCompetition(body: Record<string, unknown>) {
  requireInput(formats.includes(body.format as Format), "Pilih format penilaian.");
  const format = body.format as Format;
  const criteria: Criterion[] = [];
  if (format === "rubric") {
    requireInput(Array.isArray(body.criteria) && body.criteria.length >= 1 && body.criteria.length <= 8, "Masukkan 1–8 kriteria.");
    for (const row of body.criteria) {
      requireInput(row && typeof row === "object", "Kriteria tidak valid.");
      criteria.push({ label: readText(row.label, 48, "Nama kriteria"), max: number(row.max, 10000, 0.001), weight: number(row.weight, 100, 0.001) });
    }
  }
  const data: CompetitionData = {
    criteria,
    direction: body.direction === "lowest" ? "lowest" : "highest",
    unit: format === "ranking" ? readText(body.unit, 24, "Satuan", true) : "",
    participants: [],
    judges: [],
    ballots: [],
    measurements: {},
    fixtures: [],
  };
  return { name: readText(body.name, 100, "Nama lomba"), category: readText(body.category, 70, "Kategori / acara", true), format, data };
}

export function recordBallot(data: CompetitionData, judge: Judge, body: Record<string, unknown>) {
  const participant = data.participants.find(row => row.id === body.participantId);
  requireInput(participant && judgeCanScore(judge, participant), "Peserta tidak tersedia untuk juri ini.", 404);
  const values = body.values;
  requireInput(Array.isArray(values) && values.length === data.criteria.length, "Isi seluruh nilai kriteria.");
  const ballot = { judgeId: judge.id, participantId: participant.id, values: data.criteria.map((criterion, index) => number(values[index], criterion.max)) };
  const index = data.ballots.findIndex(row => row.judgeId === judge.id && row.participantId === participant.id);
  if (index === -1) data.ballots.push(ballot);
  else data.ballots[index] = ballot;
}

export function updateCompetition(data: CompetitionData, format: string, body: Record<string, unknown>, makeToken: () => string, staffArea: string | null = null) {
  const assignedArea = areaIdFor(data, body.areaId ?? staffArea);
  function assertArea(entry: { areaId?: string | null }) {
    requireInput(!staffArea || entry.areaId === staffArea, "Akses dibatasi ke lapangan yang ditugaskan.", 403);
  }
  function verifyBallotAssignments() {
    const judges = new Map(data.judges.map(judge => [judge.id, judge]));
    const participants = new Map(data.participants.map(entry => [entry.id, entry]));
    requireInput(data.ballots.every(ballot => {
      const judge = judges.get(ballot.judgeId);
      const entry = participants.get(ballot.participantId);
      return judge && entry && judgeCanScore(judge, entry);
    }), "Pemindahan ini akan membuat nilai juri yang sudah masuk berada di luar kelompoknya.");
  }
  const participant = data.participants.find(row => row.id === body.participantId);
  assertArea({ areaId: assignedArea });
  switch (body.action) {
    case "addParticipant":
      requireInput(data.participants.length < 100, "Maksimal 100 peserta per lomba.");
      data.participants.push({ areaId: assignedArea, id: randomUUID(), name: readText(body.name, 80, "Nama peserta"), team: readText(body.team, 70, "Tim / asal", true) });
      break;
    case "assignParticipant":
      requireInput(participant, "Peserta tidak ditemukan.", 404);
      assertArea(participant);
      participant.areaId = assignedArea;
      verifyBallotAssignments();
      break;
    case "removeParticipant":
      requireInput(participant, "Peserta tidak ditemukan.", 404);
      assertArea(participant);
      requireInput(data.measurements[participant.id] === undefined && !data.ballots.some(row => row.participantId === participant.id) && !data.fixtures.some(row => row.home === participant.id || row.away === participant.id), "Peserta sudah terhubung ke nilai atau pertandingan.");
      data.participants = data.participants.filter(row => row.id !== participant.id);
      break;
    case "addJudge":
      requireInput(format === "rubric" && data.judges.length < 20, "Maksimal 20 juri pada format rubrik.");
      data.judges.push({ areaId: assignedArea, id: randomUUID(), name: readText(body.name, 70, "Nama juri"), token: makeToken() });
      break;
    case "assignJudge":
    case "rotateJudge":
    case "removeJudge": {
      const judge = data.judges.find(row => row.id === body.judgeId);
      requireInput(judge, "Juri tidak ditemukan.", 404);
      assertArea(judge);
      if (body.action === "assignJudge") {
        judge.areaId = assignedArea;
        verifyBallotAssignments();
      } else if (body.action === "rotateJudge") {
        judge.token = makeToken();
      } else {
        data.judges = data.judges.filter(row => row.id !== judge.id);
        data.ballots = data.ballots.filter(row => row.judgeId !== judge.id);
      }
      break;
    }
    case "measurement":
      requireInput(format === "ranking" && participant, "Peserta atau format tidak valid.");
      assertArea(participant);
      data.measurements[participant.id] = number(body.value, 1000000000, -1000000000);
      break;
    case "addFixture": {
      requireInput(format === "match" && data.fixtures.length < 200, "Maksimal 200 pertandingan.");
      const home = data.participants.find(row => row.id === body.home);
      const away = data.participants.find(row => row.id === body.away);
      requireInput(home && away && home.id !== away.id, "Pilih dua peserta berbeda.");
      data.fixtures.push({ areaId: assignedArea, id: randomUUID(), label: readText(body.label, 70, "Nama babak", true), home: home.id, away: away.id, scores: null });
      break;
    }
    case "assignFixture":
    case "fixtureScore":
    case "removeFixture": {
      const fixture = data.fixtures.find(row => row.id === body.fixtureId);
      requireInput(format === "match" && fixture, "Pertandingan tidak ditemukan.", 404);
      assertArea(fixture);
      if (body.action === "assignFixture") fixture.areaId = assignedArea;
      else if (body.action === "fixtureScore") fixture.scores = [number(body.homeScore, 1000000), number(body.awayScore, 1000000)];
      else data.fixtures = data.fixtures.filter(row => row.id !== fixture.id);
      break;
    }
    default:
      requireInput(false, "Tindakan tidak dikenal.");
  }
}

export function standings(data: CompetitionData, format: string) {
  const byParticipant = new Map<string, Ballot[]>();
  for (const ballot of data.ballots) {
    const existing = byParticipant.get(ballot.participantId);
    if (existing) existing.push(ballot);
    else byParticipant.set(ballot.participantId, [ballot]);
  }
  const weight = data.criteria.reduce((total, row) => total + row.weight, 0);
  const rows = data.participants.map(participant => {
    const ballots = byParticipant.get(participant.id) ?? [];
    const total = ballots.reduce((sum, ballot) => sum + data.criteria.reduce((score, row, index) => score + ballot.values[index] / row.max * row.weight, 0), 0);
    const value = format === "rubric"
      ? ballots.length ? Math.round(total / ballots.length / weight * 10000) / 100 : null
      : data.measurements[participant.id] ?? null;
    const expected = format === "rubric" ? data.judges.filter(judge => judgeCanScore(judge, participant)).length : 0;
    const complete = format === "rubric" ? expected > 0 && ballots.length === expected : value !== null;
    return { ...participant, areaId: participant.areaId ?? null, value, submitted: ballots.length, expected, complete, rank: null as number | null };
  });
  const order = format === "ranking" && data.direction === "lowest" ? 1 : -1;
  rows.sort((a, b) => {
    if (a.complete !== b.complete) return a.complete ? -1 : 1;
    if (a.value === null) return b.value === null ? 0 : 1;
    if (b.value === null) return -1;
    return order * (a.value - b.value);
  });
  const groups = new Map<string | null, { count: number; value: number | null; rank: number }>();
  for (const row of rows) {
    if (!row.complete) continue;
    const group = groups.get(row.areaId);
    const count = (group?.count ?? 0) + 1;
    row.rank = group?.value === row.value ? group.rank : count;
    groups.set(row.areaId, { count, value: row.value, rank: row.rank });
  }
  return rows;
}

export function matchResults(data: CompetitionData) {
  const names = new Map(data.participants.map(row => [row.id, row.name]));
  return data.fixtures.map(fixture => {
    const homeName = names.get(fixture.home) ?? "";
    const awayName = names.get(fixture.away) ?? "";
    const score = fixture.scores;
    const result = !score ? "" : score[0] === score[1] ? "Seri" : score[0] > score[1] ? homeName : awayName;
    return { ...fixture, areaId: fixture.areaId ?? null, homeName, awayName, result };
  });
}

export function canFinalize(data: CompetitionData, format: string) {
  if (format === "match") return data.fixtures.length > 0 && data.fixtures.every(row => row.scores !== null);
  return data.participants.length > 0 && standings(data, format).every(row => row.complete);
}
