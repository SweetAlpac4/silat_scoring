import { randomUUID } from "node:crypto";
import { areaIdFor, readText, requireInput, type CompetitionData, type CompetitionScreen } from "./scoring";

export function readColumns(value: unknown) {
  const columns = value === undefined ? 0 : value;
  requireInput(typeof columns === "number" && Number.isInteger(columns) && columns >= 0 && columns <= 4, "Pilih Otomatis atau 1–4 kolom.");
  return columns;
}

export function updateOrganization(data: CompetitionData, body: Record<string, unknown>) {
  const areas = data.areas ??= [];
  const screens = data.screens ??= [];
  if (body.action === "addArea" || body.action === "renameArea") {
    const name = readText(body.name, 55, "Nama lapangan atau kelompok");
    const area = areas.find(entry => entry.id === body.areaId);
    requireInput(!areas.some(entry => entry !== area && entry.name.toLocaleLowerCase("id") === name.toLocaleLowerCase("id")), "Nama lapangan atau kelompok sudah dipakai.");
    if (body.action === "renameArea") {
      requireInput(area, "Lapangan atau kelompok tidak ditemukan.", 404);
      area.name = name;
    } else {
      requireInput(areas.length < 24, "Maksimal 24 lapangan atau kelompok per lomba.");
      areas.push({ id: randomUUID(), name });
    }
    return;
  }

  const screen = screens.find(entry => entry.id === body.screenId);
  if (body.action === "removeScreen") {
    requireInput(screen, "Monitor tidak ditemukan.", 404);
    data.screens = screens.filter(entry => entry !== screen);
    return;
  }
  const name = readText(body.name, 55, "Nama monitor");
  const layout = body.layout;
  const theme = body.theme ?? "inherit";
  requireInput(theme === "inherit" || theme === "light" || theme === "dark", "Tema monitor tidak valid.");
  requireInput(layout === "inherit" || layout === "grid" || layout === "list", "Tata letak monitor tidak valid.");
  requireInput(Array.isArray(body.areaIds) && body.areaIds.length > 0 && body.areaIds.length <= areas.length, "Pilih lapangan atau kelompok untuk monitor ini.");
  const ids = [...new Set(body.areaIds.map(id => areaIdFor(data, id)))];
  const areaIds = ids.filter((id): id is string => Boolean(id));
  requireInput(areaIds.length === ids.length, "Lapangan atau kelompok tidak valid.");
  const config: Omit<CompetitionScreen, "id"> = { name, layout, theme, columns: readColumns(body.columns), areaIds };
  if (body.action === "editScreen") {
    requireInput(screen, "Monitor tidak ditemukan.", 404);
    Object.assign(screen, config);
  } else {
    requireInput(screens.length < 24, "Maksimal 24 monitor per lomba.");
    screens.push({ id: randomUUID(), ...config });
  }
}
