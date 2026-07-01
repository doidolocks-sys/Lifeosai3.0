import type { ModuleDef } from "@/lib/modules";

export type MoodKey =
  | "EQUILIBRADO"
  | "ANSIOSO"
  | "IRRITADO"
  | "DESANIMADO"
  | "EUFORICO";

interface MoodOption {
  key: MoodKey;
  label: string;
  short: string;
  hex: string;
  accentKey: ModuleDef["accent"];
  icon: string;
  description: string;
}

export const MOOD_OPTIONS: Record<MoodKey, MoodOption> = {
  EQUILIBRADO: {
    key: "EQUILIBRADO",
    label: "Equilibrado",
    short: "EQ",
    hex: "#2bff88",
    accentKey: "green",
    icon: "Scale",
    description: "Estado neutro e estável.",
  },
  ANSIOSO: {
    key: "ANSIOSO",
    label: "Ansioso",
    short: "AN",
    hex: "#ffb627",
    accentKey: "amber",
    icon: "Wind",
    description: "Inquietude, preocupação.",
  },
  IRRITADO: {
    key: "IRRITADO",
    label: "Irritado",
    short: "IR",
    hex: "#ff3b5c",
    accentKey: "red",
    icon: "Flame",
    description: "Frustração, raiva.",
  },
  DESANIMADO: {
    key: "DESANIMADO",
    label: "Desanimado",
    short: "DE",
    hex: "#4d8aff",
    accentKey: "blue",
    icon: "CloudRain",
    description: "Baixa energia, tristeza.",
  },
  EUFORICO: {
    key: "EUFORICO",
    label: "Eufórico",
    short: "EU",
    hex: "#ff8a1f",
    accentKey: "amber",
    icon: "Rocket",
    description: "Energia alta, empolgação.",
  },
};

export const MOOD_KEYS = Object.keys(MOOD_OPTIONS) as MoodKey[];
