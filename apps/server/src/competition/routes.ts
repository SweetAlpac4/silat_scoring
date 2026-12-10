import { randomBytes } from "node:crypto";
import { Router, type Request } from "express";
import type { Competition, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { defaultMonitor, readMonitor } from "./monitor";
import { updateOrganization } from "./organization";
import {
  areaIdFor, canFinalize, createCompetition, judgeCanScore, matchResults, readText, recordBallot, requireInput, standings,
  updateCompetition, type CompetitionData, type CompetitionScreen,
} from "./scoring";

export const competitionRouter = Router();

competitionRouter.use((req, res, next) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  if (req.method === "POST" || req.method === "PATCH") {
    requireInput(req.is("application/json") && req.get("Sec-Fetch-Site") !== "cross-site", "Permintaan tidak valid.", 403);
    requireInput(req.body && typeof req.body === "object" && !Array.isArray(req.body), "Isi permintaan tidak valid.");
  }
  next();
});

const makeToken = () => randomBytes(24).toString("base64url");
const dataOf = (row: Competition) => row.data as unknown as CompetitionData;

async function organizerId(req: Request) {
  const { getOrganizer } = await import("./auth.mjs");
  const session = await getOrganizer(req);
  requireInput(session, "Masuk sebagai penyelenggara.", 401);
  return session.user.id;
}

type Access = { owner: boolean; areaId: string | null };

async function competitionAccess(db: Prisma.TransactionClient, row: Competition, userId: string): Promise<Access> {
  if (row.ownerId === userId) return { owner: true, areaId: null };
  const member = await db.competitionMember.findUnique({
    where: { competitionId_userId: { competitionId: row.id, userId } },
    select: { areaId: true },
  });
  requireInput(member, "Lomba tidak ditemukan.", 404);
  return { owner: false, areaId: member.areaId };
}

function resultView(row: Competition, areaIds?: ReadonlySet<string | null>, screen?: CompetitionScreen) {
  const data = dataOf(row);
  const { activeTheme, layout = "auto", columns = 0, themes } = data.monitor ?? defaultMonitor;
  const theme = screen?.theme && screen.theme !== "inherit" ? screen.theme : activeTheme;
  const includes = (entry: { areaId: string | null }) => !areaIds || areaIds.has(entry.areaId);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    format: row.format,
    finalizedAt: row.finalizedAt,
    unit: data.unit,
    direction: data.direction,
    judgeCount: data.judges.length,
    areas: (data.areas ?? []).filter(area => !areaIds || areaIds.has(area.id)),
    screenName: screen?.name,
    monitorStyle: {
      theme,
      layout: screen && screen.layout !== "inherit" ? screen.layout : layout,
      columns: screen ? screen.columns : columns,
      ...themes[theme],
    },
    standings: row.format === "match" ? [] : standings(data, row.format).filter(includes),
    matches: row.format === "match" ? matchResults(data).filter(includes) : [],
  };
}

async function organizerView(row: Competition, access: Access) {
  const data = dataOf(row);
  const area = access.areaId;
  const scoped = (entry: { areaId?: string | null }) => !area || entry.areaId === area;
  const participants = row.format === "match" ? data.participants : data.participants.filter(scoped);
  const staff = access.owner ? await prisma.competitionMember.findMany({
    where: { competitionId: row.id },
    select: { id: true, name: true, areaId: true, inviteKey: true, user: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  }) : [];
  return {
    ...resultView(row, area ? new Set([area]) : undefined),
    access,
    staff,
    screens: access.owner ? data.screens ?? [] : [],
    displayKey: access.owner ? row.displayKey : null,
    monitorSettings: { ...defaultMonitor, ...data.monitor },
    monitorDefaults: defaultMonitor,
    canFinalize: access.owner && canFinalize(data, row.format),
    participants,
    criteria: data.criteria,
    judges: data.judges.filter(scoped).map(judge => ({
      ...judge,
      eligible: data.participants.filter(participant => judgeCanScore(judge, participant)).length,
      submitted: data.ballots.filter(ballot => ballot.judgeId === judge.id).length,
    })),
  };
}

function judgeView(row: Competition, token: string) {
  const data = dataOf(row);
  const judge = data.judges.find(entry => entry.token === token);
  requireInput(row.format === "rubric" && judge && token.length === 32, "Tautan juri tidak aktif.", 404);
  return {
    name: row.name, category: row.category, finalizedAt: row.finalizedAt, data, judge,
    ballotByParticipant: Object.fromEntries(data.ballots.filter(ballot => ballot.judgeId === judge.id).map(ballot => [ballot.participantId, ballot.values])),
  };
}

function judgeResponse(view: ReturnType<typeof judgeView>) {
  return {
    name: view.name, category: view.category, finalizedAt: view.finalizedAt, judgeName: view.judge.name,
    areaName: view.data.areas?.find(area => area.id === view.judge.areaId)?.name,
    participants: view.data.participants.filter(entry => judgeCanScore(view.judge, entry)),
    criteria: view.data.criteria, ballots: view.ballotByParticipant,
  };
}

async function lockCompetition(tx: Prisma.TransactionClient, id: string) {
  // Serialize score edits, staff access changes and finalization across server instances.
  const rows = await tx.$queryRaw<Competition[]>`SELECT * FROM "Competition" WHERE id = ${id} FOR UPDATE`;
  requireInput(rows[0], "Lomba tidak ditemukan.", 404);
  return rows[0];
}

competitionRouter.get("/display/:key", async (req, res) => {
  const row = await prisma.competition.findUnique({ where: { displayKey: req.params.key } });
  requireInput(row, "Layar hasil belum dibagikan atau tautannya sudah berubah.", 404);
  res.json(resultView(row));
});

competitionRouter.get("/display/screen/:competitionId/:screenId", async (req, res) => {
  const row = await prisma.competition.findUnique({ where: { id: req.params.competitionId } });
  requireInput(row?.displayKey, "Monitor tidak tersedia.", 404);
  const screen = dataOf(row).screens?.find(entry => entry.id === req.params.screenId);
  requireInput(screen, "Monitor tidak tersedia.", 404);
  res.json(resultView(row, new Set(screen.areaIds), screen));
});

competitionRouter.post("/join", async (req, res) => {
  const userId = await organizerId(req);
  const inviteKey = req.body.key;
  requireInput(typeof inviteKey === "string" && /^[A-Za-z0-9_-]{32}$/.test(inviteKey), "Undangan panitia tidak aktif.", 404);
  const competitionId = await prisma.$transaction(async tx => {
    const candidate = await tx.competitionMember.findUnique({ where: { inviteKey }, select: { competitionId: true } });
    requireInput(candidate, "Undangan panitia sudah dipakai atau dicabut.", 404);
    const row = await lockCompetition(tx, candidate.competitionId);
    requireInput(row.ownerId !== userId, "Pemilik lomba sudah memiliki akses.");
    const existing = await tx.competitionMember.findUnique({
      where: { competitionId_userId: { competitionId: row.id, userId } },
      select: { id: true },
    });
    requireInput(!existing, "Akun ini sudah terdaftar sebagai panitia.");
    const updated = await tx.competitionMember.updateMany({ where: { inviteKey, userId: null }, data: { userId, inviteKey: null } });
    requireInput(updated.count === 1, "Undangan panitia sudah dipakai atau dicabut.", 404);
    return row.id;
  });
  res.json({ competitionId });
});

competitionRouter.get("/:id/judge", async (req, res) => {
  const token = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{32})$/)?.[1];
  requireInput(token, "Tautan juri tidak aktif.", 404);
  const row = await prisma.competition.findUnique({ where: { id: req.params.id } });
  requireInput(row, "Tautan juri tidak aktif.", 404);
  res.json(judgeResponse(judgeView(row, token)));
});

competitionRouter.post("/:id/judge", async (req, res) => {
  const token = req.get("Authorization")?.match(/^Bearer ([A-Za-z0-9_-]{32})$/)?.[1];
  requireInput(token, "Tautan juri tidak aktif.", 404);
  const result = await prisma.$transaction(async tx => {
    const row = await lockCompetition(tx, req.params.id);
    const view = judgeView(row, token);
    requireInput(!row.finalizedAt, "Hasil lomba sudah dikunci.", 409);
    recordBallot(view.data, view.judge, req.body);
    await tx.competition.update({ where: { id: row.id }, data: { data: view.data } });
    return judgeResponse(judgeView(row, token));
  });
  res.json(result);
});

competitionRouter.get("/", async (req, res) => {
  const ownerId = await organizerId(req);
  const rows = await prisma.competition.findMany({
    where: { OR: [{ ownerId }, { members: { some: { userId: ownerId } } }] },
    select: {
      id: true, name: true, category: true, format: true, displayKey: true, finalizedAt: true, updatedAt: true, data: true, ownerId: true,
      members: { where: { userId: ownerId }, select: { areaId: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  res.json(rows.map(({ data, displayKey, ownerId: rowOwner, members, ...row }) => {
    const area = members[0]?.areaId;
    const participants = (data as unknown as CompetitionData).participants;
    return { ...row, published: Boolean(displayKey), staff: rowOwner !== ownerId,
      participantCount: participants.filter(entry => row.format === "match" || !area || entry.areaId === area).length };
  }));
});

competitionRouter.post("/", async (req, res) => {
  const ownerId = await organizerId(req);
  const row = await prisma.competition.create({ data: { ownerId, ...createCompetition(req.body) } });
  res.status(201).json(await organizerView(row, { owner: true, areaId: null }));
});

competitionRouter.get("/:id", async (req, res) => {
  const ownerId = await organizerId(req);
  const row = await prisma.competition.findUnique({ where: { id: req.params.id } });
  requireInput(row, "Lomba tidak ditemukan.", 404);
  res.json(await organizerView(row, await competitionAccess(prisma, row, ownerId)));
});

const ownerActions = new Set(["publish", "unpublish", "setMonitor", "finalize", "addArea", "renameArea",
  "addScreen", "editScreen", "removeScreen", "inviteStaff", "editStaff", "removeStaff"]);

competitionRouter.patch("/:id", async (req, res) => {
  const userId = await organizerId(req);
  const { row, access } = await prisma.$transaction(async tx => {
    const row = await lockCompetition(tx, req.params.id);
    const access = await competitionAccess(tx, row, userId);
    const data = dataOf(row);
    const action = req.body.action;
    requireInput(typeof action === "string", "Tindakan tidak dikenal.");
    requireInput(access.owner || !ownerActions.has(action), "Tindakan ini hanya tersedia untuk pemilik lomba.", 403);
    const save = async (data: Prisma.CompetitionUpdateInput) => ({ row: await tx.competition.update({ where: { id: row.id }, data }), access });

    switch (action) {
      case "publish":
      case "unpublish":
        return save({ displayKey: action === "publish" ? row.displayKey ?? makeToken() : null });
      case "setMonitor":
        data.monitor = readMonitor(req.body.settings, row.format);
        return save({ data });
      case "addArea":
      case "renameArea":
      case "addScreen":
      case "editScreen":
      case "removeScreen":
        updateOrganization(data, req.body);
        return save({ data });
      case "inviteStaff": {
        const total = await tx.competitionMember.count({ where: { competitionId: row.id } });
        requireInput(total < 40, "Maksimal 40 panitia per lomba.");
        const name = readText(req.body.name, 70, "Nama atau tugas panitia");
        await tx.competitionMember.create({ data: { competitionId: row.id, name, areaId: areaIdFor(data, req.body.areaId), inviteKey: makeToken() } });
        return { row, access };
      }
      case "editStaff":
      case "removeStaff": {
        const member = await tx.competitionMember.findFirst({ where: { id: req.body.memberId, competitionId: row.id } });
        requireInput(member, "Panitia tidak ditemukan.", 404);
        if (action === "removeStaff") await tx.competitionMember.delete({ where: { id: member.id } });
        else await tx.competitionMember.update({ where: { id: member.id }, data: {
          name: readText(req.body.name, 70, "Nama atau tugas panitia"), areaId: areaIdFor(data, req.body.areaId),
        } });
        return { row, access };
      }
    }
    requireInput(!row.finalizedAt, "Hasil lomba sudah dikunci.", 409);
    if (action === "finalize") {
      requireInput(canFinalize(data, row.format), "Lengkapi semua nilai sebelum mengunci hasil.");
      return save({ finalizedAt: new Date() });
    }
    updateCompetition(data, row.format, req.body, makeToken, access.areaId);
    return save({ data });
  });
  res.json(await organizerView(row, access));
});

function csvCell(value: unknown) {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  const text = String(value);
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

competitionRouter.get(["/:id/results.csv", "/:id/judges.csv"], async (req, res) => {
  const userId = await organizerId(req);
  requireInput(typeof req.params.id === "string", "Lomba tidak ditemukan.", 404);
  const row = await prisma.competition.findUnique({ where: { id: req.params.id } });
  requireInput(row, "Lomba tidak ditemukan.", 404);
  const access = await competitionAccess(prisma, row, userId);
  const data = dataOf(row);
  const requested = req.query.area;
  requireInput(requested === undefined || typeof requested === "string", "Filter lapangan tidak valid.");
  const area = requested === "unassigned" ? null : areaIdFor(data, requested ?? access.areaId);
  requireInput(!access.areaId || area === access.areaId, "Akses dibatasi ke lapangan yang ditugaskan.", 403);
  const filter = requested || access.areaId ? new Set([area]) : undefined;
  const result = resultView(row, filter);
  const areas = data.areas ?? [];
  const names = new Map(areas.map(entry => [entry.id, entry.name]));
  const positions = new Map(areas.map((entry, index) => [entry.id, index]));
  const areaName = (areaId?: string | null) => areaId ? names.get(areaId) ?? "" : "";
  const areaPosition = (areaId?: string | null) => positions.get(areaId ?? "") ?? areas.length;
  const status = row.finalizedAt ? "Resmi" : "Sementara";
  const judgeExport = req.path.endsWith("/judges.csv");
  requireInput(!judgeExport || row.format === "rubric", "Rincian juri tersedia untuk format rubrik.", 404);

  const rows: unknown[][] = [];
  if (judgeExport) {
    const participants = new Map(result.standings.map(entry => [entry.id, entry]));
    const judges = new Map(data.judges.map(entry => [entry.id, entry]));
    rows.push(["Lomba", "Kategori", "Lapangan / Kelompok Peserta", "Peserta", "Tim / Asal", "Juri", "Kelompok Juri",
      "Kriteria", "Nilai Juri", "Maksimum", "Bobot", "Status"]);
    const ballots = data.ballots.filter(ballot => participants.has(ballot.participantId)).sort((first, second) =>
      areaPosition(participants.get(first.participantId)?.areaId) - areaPosition(participants.get(second.participantId)?.areaId),
    );
    for (const ballot of ballots) {
      const participant = participants.get(ballot.participantId);
      const judge = judges.get(ballot.judgeId);
      if (!participant || !judge) continue;
      for (const [index, criterion] of data.criteria.entries()) {
        rows.push([row.name, row.category, areaName(participant.areaId), participant.name, participant.team, judge.name,
          areaName(judge.areaId) || "Semua kelompok", criterion.label, ballot.values[index], criterion.max, criterion.weight, status]);
      }
    }
  } else if (row.format === "match") {
    rows.push(["Lomba", "Kategori", "Lapangan / Kelompok", "Babak", "Peserta A", "Peserta B", "Skor A", "Skor B", "Hasil", "Status"]);
    for (const match of result.matches.sort((first, second) => areaPosition(first.areaId) - areaPosition(second.areaId))) {
      rows.push([row.name, row.category, areaName(match.areaId), match.label, match.homeName, match.awayName,
        match.scores?.[0], match.scores?.[1], match.result, match.scores ? status : "Belum lengkap"]);
    }
  } else {
    rows.push(["Lomba", "Kategori", "Lapangan / Kelompok", "Peringkat", "Peserta", "Tim / Asal", "Nilai", "Satuan", "Status"]);
    for (const entry of result.standings.sort((first, second) => areaPosition(first.areaId) - areaPosition(second.areaId))) {
      rows.push([row.name, row.category, areaName(entry.areaId), entry.rank, entry.name, entry.team, entry.value,
        result.unit || (row.format === "rubric" ? "/100" : ""), entry.complete ? status : "Belum lengkap"]);
    }
  }
  const suffix = filter ? `-${area ?? "tanpa-kelompok"}` : "";
  res.attachment(`${judgeExport ? "nilai-juri" : "hasil"}-${row.id}${suffix}.csv`).type("text/csv; charset=utf-8").send("\uFEFF" + rows.map(entry => entry.map(csvCell).join(",")).join("\r\n"));
});
