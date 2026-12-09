import writeExcelFile, { type Row } from "write-excel-file/node";
import { totals, type Match, type ScoreEvent } from "../sicor/domain";

const actionLabels = { ts: "T+S", st: "S.T", sk: "S.K", sj: "S.J", t1: "T1", t2: "T2", p1: "P1", p2: "P2" };
const statusLabels = { pending: "Menunggu", approved: "Sah", confirmed: "Konfirmasi", rejected: "Dibatalkan" };

const header = (titles: string[]): Row => titles.map((value) => ({
  value, fontWeight: "bold", color: "#FFFFFF", backgroundColor: "#8A292C",
}));
const columns = (widths: number[]) => widths.map((width) => ({ width }));
const row = (values: (string | number | null)[]): Row => values.map((value) => {
  if (value === null) return null;
  return typeof value === "string" ? { value, type: String } : { value, type: Number };
});

export function exportSicorWorkbook(matches: Match[], events: ScoreEvent[]) {
  const matchesById = new Map(matches.map((match) => [match.id, match]));
  const results: Row[] = matches.map((match) => {
    const { result } = match;
    const score = result?.score ?? totals(events.filter(({ matchId }) => matchId === match.id));
    const winner = result ? result.winner === "draw" ? "Seri" : match[result.winner].name : "Belum dikunci";
    return row([
      match.number, match.arena, match.category, match.yellow.name, match.blue.name,
      score.yellow, score.blue, winner, result ? new Date(result.at).toISOString() : null,
    ]);
  });
  const judges: Row[] = events.flatMap((event) => {
    const match = matchesById.get(event.matchId);
    if (!match) return [];
    return [row([
      match.number, match.arena, `Juri ${event.seat}`, event.judgeName || null, event.round,
      event.side === "yellow" ? "Kuning" : "Biru", match[event.side].name, actionLabels[event.action],
      event.points, event.status === "approved" ? event.points : 0, statusLabels[event.status], new Date(event.at).toISOString(),
    ])];
  });
  return writeExcelFile([
    [header(["Partai", "Arena", "Kategori", "Pesilat Kuning", "Pesilat Biru", "Skor Kuning", "Skor Biru", "Hasil", "Waktu (UTC)"]), ...results],
    [header(["Partai", "Arena", "Posisi", "Nama Juri", "Babak", "Sudut", "Pesilat", "Teknik", "Nilai Input", "Nilai Sah", "Status", "Diterima (UTC)"]), ...judges],
  ], {
    sheets: ["Hasil Partai", "Juri"],
    columns: [columns([10, 15, 20, 25, 25, 13, 13, 25, 25]), columns([10, 15, 12, 26, 8, 12, 25, 12, 13, 12, 16, 25])],
    stickyRowsCount: 1,
    buffer: true,
  });
}
