// Central definition of all LIFE OS IA modules.
// Used by navigation, logging, charts, context menus, AI features.

export type ModuleId =
  | "DASHBOARD"
  | "ROTINA"
  | "PRAZO"
  | "FLEXIVEL"
  | "HUMOR"
  | "PATERNIDADE"
  | "GASTOS";

export interface ModuleDef {
  id: ModuleId;
  label: string;
  shortLabel: string;
  description: string;
  accent: "cyan" | "magenta" | "purple" | "green" | "amber" | "red" | "blue";
  icon: string; // lucide icon name
}

export const MODULES: ModuleDef[] = [
  {
    id: "DASHBOARD",
    label: "Dashboard",
    shortLabel: "CORE",
    description: "Cérebro central do sistema. Gráficos, insights IA e histórico.",
    accent: "cyan",
    icon: "LayoutDashboard",
  },
  {
    id: "ROTINA",
    label: "Rotina",
    shortLabel: "DAILY",
    description: "Tarefas diárias com máquina de estados Pendente / Concluída / Pulada.",
    accent: "green",
    icon: "Repeat",
  },
  {
    id: "PRAZO",
    label: "Tarefas com Prazo",
    shortLabel: "DEADLINE",
    description: "Tarefas não-diárias com data limite e contador de atraso.",
    accent: "amber",
    icon: "CalendarClock",
  },
  {
    id: "FLEXIVEL",
    label: "Tarefas Flexíveis",
    shortLabel: "FLEX",
    description: "Lembretes esporádicos sem vencimento. Conta dias desde a última conclusão.",
    accent: "purple",
    icon: "Shuffle",
  },
  {
    id: "HUMOR",
    label: "Humor",
    shortLabel: "MOOD",
    description: "Registro emocional rápido no cabeçalho. Alimenta insights da IA.",
    accent: "magenta",
    icon: "HeartPulse",
  },
  {
    id: "PATERNIDADE",
    label: "Paternidade",
    shortLabel: "DAD",
    description: "Acompanhamento da idade do filho e sugestões de atividades via IA.",
    accent: "blue",
    icon: "Baby",
  },
  {
    id: "GASTOS",
    label: "Gastos",
    shortLabel: "FINANCE",
    description: "Salário, blocos orçamentários e contas a pagar com máquina de estados.",
    accent: "red",
    icon: "Wallet",
  },
];

export const MODULE_MAP: Record<ModuleId, ModuleDef> = MODULES.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<ModuleId, ModuleDef>
);

export const ACCENT_HEX: Record<ModuleDef["accent"], string> = {
  cyan: "#22e5ff",
  magenta: "#ff2d95",
  purple: "#b14dff",
  green: "#2bff88",
  amber: "#ffb627",
  red: "#ff3b5c",
  blue: "#4d8aff",
};

export const ACCENT_CLASS: Record<ModuleDef["accent"], string> = {
  cyan: "text-[#22e5ff]",
  magenta: "text-[#ff2d95]",
  purple: "text-[#b14dff]",
  green: "text-[#2bff88]",
  amber: "text-[#ffb627]",
  red: "text-[#ff3b5c]",
  blue: "text-[#4d8aff]",
};

export const ACCENT_GLOW: Record<ModuleDef["accent"], string> = {
  cyan: "glow-cyan",
  magenta: "glow-magenta",
  purple: "glow-purple",
  green: "glow-green",
  amber: "glow-amber",
  red: "glow-red",
  blue: "glow-cyan",
};
