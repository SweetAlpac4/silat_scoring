import { requireInput } from "./scoring";
import { readColumns } from "./organization";

const borderStyles = ["none", "line", "bold", "double", "dashed"] as const;
const cornerStyles = ["round", "square"] as const;
const monitorLayouts = ["auto", "list", "spotlight", "split", "grid"] as const;

type MonitorTheme = {
  leftScore: string;
  rightScore: string;
  leftColor: string;
  rightColor: string;
  background: string;
  accent: string;
  borderColor: string;
  borderStyle: typeof borderStyles[number];
  corners: typeof cornerStyles[number];
  fillSides: boolean;
};

export type MonitorSettings = {
  activeTheme: "light" | "dark";
  layout?: typeof monitorLayouts[number];
  columns?: number;
  themes: { light: MonitorTheme; dark: MonitorTheme };
};

export const defaultMonitor: MonitorSettings = {
  activeTheme: "light",
  layout: "auto",
  columns: 0,
  themes: {
    light: {
      leftScore: "#764400", rightScore: "#18457e", leftColor: "#edaa18", rightColor: "#6caafa",
      background: "#fff8ed", accent: "#832229", borderColor: "#a98772", borderStyle: "none",
      corners: "round", fillSides: false,
    },
    dark: {
      leftScore: "#ffda52", rightScore: "#92c5ff", leftColor: "#91601e", rightColor: "#285b91",
      background: "#15141c", accent: "#ffaaa7", borderColor: "#8f7885", borderStyle: "none",
      corners: "round", fillSides: false,
    },
  },
};

function readColor(value: unknown) {
  requireInput(typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value), "Gunakan kode warna heksadesimal 6 digit.");
  return value.toLowerCase();
}

function readTheme(value: unknown): MonitorTheme {
  const theme = value as Record<string, unknown> | undefined;
  requireInput(theme && typeof theme === "object" && !Array.isArray(theme), "Pengaturan tema tidak valid.");
  const borderStyle = borderStyles.find(style => style === theme.borderStyle);
  const corners = cornerStyles.find(style => style === theme.corners);
  requireInput(borderStyle && corners && typeof theme.fillSides === "boolean", "Pilih gaya border dan sudut yang tersedia.");
  return {
    leftScore: readColor(theme.leftScore),
    rightScore: readColor(theme.rightScore),
    leftColor: readColor(theme.leftColor),
    rightColor: readColor(theme.rightColor),
    background: readColor(theme.background),
    accent: readColor(theme.accent),
    borderColor: readColor(theme.borderColor),
    borderStyle,
    corners,
    fillSides: theme.fillSides,
  };
}

export function readMonitor(value: unknown, competitionFormat: string): MonitorSettings {
  const settings = value as { activeTheme?: unknown; layout?: unknown; columns?: unknown; themes?: Record<string, unknown> } | undefined;
  requireInput(settings && (settings.activeTheme === "light" || settings.activeTheme === "dark"), "Pilih tema Terang atau Gelap.");
  const layout = monitorLayouts.find(option => option === (settings.layout ?? "auto"));
  requireInput(layout && (layout !== "split" || competitionFormat === "match"), "Pilih tata letak yang sesuai dengan format lomba.");
  return {
    activeTheme: settings.activeTheme,
    layout,
    columns: readColumns(settings.columns),
    themes: { light: readTheme(settings.themes?.light), dark: readTheme(settings.themes?.dark) },
  };
}
