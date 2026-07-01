"use client";

import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { NeonDivider } from "@/components/cyber/neon-divider";
import { ModulePlaceholder } from "@/components/modules/module-placeholder";
import { MODULE_MAP, MODULES, ACCENT_HEX } from "@/lib/modules";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useNavStore } from "@/store/nav";
import { usePanicConfig } from "@/store/panic-config";
import { useUIStore } from "@/store/ui";
import { Button } from "@/components/ui/button";
import { dayKey } from "@/lib/date";
import { AiCommandCenter } from "@/components/modules/dashboard/ai-command-center";
import { HistoryManager } from "@/components/modules/dashboard/history-manager";
import { DataToolbar } from "@/components/modules/dashboard/data-toolbar";
import { NeuralActivity } from "@/components/cyber/neural-activity";
import { TodayPanel } from "@/components/modules/dashboard/today-panel";

import { WeeklyRetrospective } from "@/components/modules/dashboard/weekly-retrospective";
import { StreaksAchievements } from "@/components/modules/dashboard/streaks-achievements";
import { NeuralActivityPanel } from "@/components/modules/dashboard/neural-activity-panel";
import { Reveal } from "@/components/cyber/reveal";

interface LogEntry {
  id: string;
  module: string;
  action: string;
  title: string;
  description: string | null;
  createdAt: string;
}

interface StatsCounts {
  logs: number;
  routine: number;
  prazo: number;
  flexivel: number;
  moods: number;
  activities: number;
  bills: number;
  blocks: number;
}

const MODULE_IDS = MODULES.map((m) => m.id).filter((id) => id !== "DASHBOARD");

/**
 * StatusChip — compact metric chip for the system status bar.
 * Shows icon + label + value with accent coloring, clickable to navigate.
 */
function StatusChip({
  icon,
  label,
  value,
  accent,
  onClick,
}: {
  icon: string;
  label: string;
  value: string;
  accent: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="btn-cyber group flex items-center gap-3 rounded-lg border border-[#b14dff]/15 bg-[#16162e]/60 px-4 py-3 transition-all hover:-translate-y-0.5 hover:border-[#b14dff]/30"
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = `${accent}55`;
        e.currentTarget.style.boxShadow = `0 0 16px ${accent}15, inset 0 0 16px ${accent}05`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = "";
        e.currentTarget.style.boxShadow = "";
      }}
    >
      <div
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md border transition-all"
        style={{
          borderColor: `${accent}44`,
          background: `${accent}12`,
          color: accent,
        }}
      >
        <Icon name={icon} size={15} />
      </div>
      <div className="text-left">
        <div className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          {label}
        </div>
        <div
          className="text-lg font-bold tabular-nums leading-tight"
          style={{ color: accent }}
        >
          {value}
        </div>
      </div>
    </button>
  );
}

export function DashboardModule() {
  const setModule = useNavStore((s) => s.setModule);
  const setPanicOpen = useUIStore((s) => s.setPanicOpen);
  const lastResponse = usePanicConfig((s) => s.lastResponse);
  const lastRunAt = usePanicConfig((s) => s.lastRunAt);

  const { data: logData } = useQuery<{ logs: LogEntry[] }>({
    queryKey: ["logs", "dashboard-preview"],
    queryFn: async () => {
      const res = await fetch("/api/log?limit=200");
      return res.json();
    },
  });
  const recentLogs = (logData?.logs ?? []).slice(0, 10);
  const allLogs = logData?.logs ?? [];

  const { data: statsData } = useQuery<{ counts: StatsCounts }>({
    queryKey: ["stats"],
    queryFn: async () => {
      const res = await fetch("/api/stats");
      return res.json();
    },
  });
  const counts: StatsCounts = statsData?.counts ?? {
    logs: 0,
    routine: 0,
    prazo: 0,
    flexivel: 0,
    moods: 0,
    activities: 0,
    bills: 0,
    blocks: 0,
  };

  // Build per-module activity counts for last 7 days
  const today = dayKey();
  const last7 = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return dayKey(d);
  });

  const moduleActivity = MODULE_IDS.map((id) => {
    const def = MODULE_MAP[id];
    const counts = last7.map((day) => {
      return allLogs.filter((l) => {
        if (l.module !== id) return false;
        return l.createdAt.slice(0, 10) === day;
      }).length;
    });
    const total = counts.reduce((a, b) => a + b, 0);
    return { id, def, counts, total };
  }).sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-5">
      {/* HERO */}
      <NeonCard accent="cyan" className="relative overflow-hidden p-6 sm:p-8 animate-boot">
        <div className="absolute inset-0 grid-bg opacity-30" />
        <NeuralActivity />
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#22e5ff]/10 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-[#b14dff]/10 blur-3xl" />
        {/* animated scanline sweep */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-30 animate-scan"
          style={{
            backgroundImage:
              "linear-gradient(180deg, transparent, rgba(34,229,255,0.25), transparent)",
          }}
        />
        <div className="relative">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#22e5ff]/40 bg-[#22e5ff]/10 px-3.5 py-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2bff88] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2bff88]" />
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#22e5ff]">
              Neural core online
            </span>
            <span className="text-[#22e5ff]/40">·</span>
            <span className="font-mono text-[9px] text-[#2bff88]/80">
              {new Date().getFullYear()} edition
            </span>
          </div>
          <h1 className="font-display text-3xl font-extrabold uppercase leading-tight tracking-[0.12em] text-white sm:text-5xl sm:leading-tight">
            <span
              className="glitch text-[#22e5ff] text-glow-cyan"
              data-text="LIFE"
            >
              LIFE
            </span>{" "}
            <span
              className="glitch text-[#ff2d95] text-glow-magenta"
              data-text="OS"
            >
              OS
            </span>{" "}
            <span
              className="glitch text-[#b14dff] text-glow-purple"
              data-text="IA"
            >
              IA
            </span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Sistema operacional neural de vida. Centraliza rotina, tarefas,
            humor, paternidade e gastos — com IA cruzando dados para gerar
            insights em tempo real.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <HeroActionButton
              onClick={() => setModule("ROTINA")}
              accent="green"
              icon="Repeat"
              label="Abrir Rotina"
            />
            <HeroActionButton
              onClick={() => setModule("HUMOR")}
              accent="magenta"
              icon="HeartPulse"
              label="Registrar Humor"
            />
            <HeroActionButton
              onClick={() => setModule("GASTOS")}
              accent="red"
              icon="Wallet"
              label="Ver Gastos"
            />
            <HeroActionButton
              onClick={() => setPanicOpen(true)}
              accent="amber"
              icon="Zap"
              label="Panic Button"
              pulse
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] uppercase tracking-[0.25em] text-muted-foreground/70">
            <span>
              Atalhos: <kbd className="font-mono text-[#22e5ff]/80">1-7</kbd> módulos
            </span>
            <span className="text-[#22e5ff]/40">·</span>
            <span>
              <kbd className="font-mono text-[#ffb627]/80">P</kbd> panic
            </span>
            <span className="text-[#22e5ff]/40">·</span>
            <span>
              <kbd className="font-mono text-[#ff2d95]/80">M</kbd> humor
            </span>
            <span className="text-[#22e5ff]/40">·</span>
            <span>
              <kbd className="font-mono text-[#b14dff]/80">Ctrl+K</kbd> paleta
            </span>
            <span className="text-[#22e5ff]/40">·</span>
            <span>
              <kbd className="font-mono text-[#2bff88]/80">Ctrl+J</kbd> capturar
            </span>
            <span className="text-[#22e5ff]/40">·</span>
            <span>
              <kbd className="font-mono text-[#b14dff]/80">Ctrl+L</kbd> assistente
            </span>
          </div>
        </div>
      </NeonCard>

      {/* SYSTEM STATUS BAR — quick at-a-glance metrics */}
      <Reveal direction="up" delay={25}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatusChip
            icon="Repeat"
            label="Rotina"
            value={String(counts.routine)}
            accent="#22e5ff"
            onClick={() => setModule("ROTINA")}
          />
          <StatusChip
            icon="Clock"
            label="Prazo"
            value={String(counts.prazo)}
            accent="#ffb627"
            onClick={() => setModule("PRAZO")}
          />
          <StatusChip
            icon="Wallet"
            label="Gastos"
            value={String(counts.bills)}
            accent="#ff3b5c"
            onClick={() => setModule("GASTOS")}
          />
          <StatusChip
            icon="HeartPulse"
            label="Humor"
            value={String(counts.moods)}
            accent="#b14dff"
            onClick={() => setModule("HUMOR")}
          />
        </div>
      </Reveal>

      {/* HOJE — central do dia (today's actions across all modules) */}
      <Reveal direction="up" delay={50}>
        <TodayPanel />
      </Reveal>

      {/* AI COMMAND CENTER — unified briefing + capture + scanner + assistant */}
      <Reveal direction="up" delay={100}>
        <AiCommandCenter />
      </Reveal>

      {/* WEEKLY RETROSPECTIVE — IA 7-day cross-module pattern analysis */}
      <Reveal direction="up" delay={150}>
        <WeeklyRetrospective />
      </Reveal>

      {/* STREAKS & ACHIEVEMENTS — gamification panel */}
      <Reveal direction="up" delay={200}>
        <StreaksAchievements />
      </Reveal>

      {/* LAST PANIC INSIGHT */}
      <NeonCard accent="red" className="p-5">
        <NeonHeader
          title="Última Recomendação Neural"
          accent="red"
          subtitle="Panic Button — a IA cruzou seus dados e disse o que fazer"
          icon={<Icon name="Zap" size={20} className="animate-pulse-glow" />}
          right={
            <Button
              variant="ghost"
              size="sm"
              className="text-[#ff3b5c] hover:text-[#ff3b5c]"
              onClick={() => setPanicOpen(true)}
            >
              <Icon name="RefreshCw" size={12} className="mr-1.5" />
              Nova análise
            </Button>
          }
        />
        <div className="mt-4">
          {lastResponse ? (
            <div className="rounded-lg border border-[#ff3b5c]/30 bg-gradient-to-br from-[#ff3b5c]/8 to-[#b14dff]/5 p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[#ff3b5c]">
                  <Icon name="Cpu" size={12} />
                  <span className="text-[9px] font-semibold uppercase tracking-[0.25em]">
                    Insight PANIC
                  </span>
                </div>
                {lastRunAt && (
                  <span className="font-mono text-[9px] text-muted-foreground">
                    {new Date(lastRunAt).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                )}
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {lastResponse}
              </div>
            </div>
          ) : (
            <div className="glitch-empty rounded-lg border border-dashed border-[#ff3b5c]/40 bg-gradient-to-br from-[#ff3b5c]/5 to-transparent p-8 text-center">
              <Icon
                name="Zap"
                size={28}
                className="mx-auto mb-2 text-[#ff3b5c] glow-pulse-red rounded-full p-1"
              />
              <p className="text-sm font-semibold text-[#ff3b5c]">
                Nenhuma análise PANIC ainda. Clique em &ldquo;Nova análise&rdquo;
                para a IA cruzar seus dados.
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Pressione <kbd className="font-mono text-[#ffb627]">P</kbd> ou clique no botão
                ⚡ no cabeçalho.
              </p>
            </div>
          )}
        </div>
      </NeonCard>



      <NeonDivider accent="purple" label="Visão Geral" icon={<Icon name="Activity" size={11} className="text-[#b14dff]" />} />

      {/* DATA TOOLBAR — export + record counts */}
      <Reveal direction="up" delay={50}>
        <DataToolbar counts={counts} />
      </Reveal>

      {/* NEURAL ACTIVITY CHART — recharts multi-line + pie view */}
      <Reveal direction="up" delay={100}>
        <NeuralActivityPanel />
      </Reveal>

      {/* MODULE GRID */}
      <div>
        <NeonHeader
          title="Módulos"
          accent="cyan"
          subtitle="Acesse qualquer subsistema neural"
          icon={<Icon name="LayoutGrid" size={20} />}
        />
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.filter((m) => m.id !== "DASHBOARD").map((m, i) => {
            const hex = ACCENT_HEX[m.accent];
            // find this module's total events for the badge
            const total = moduleActivity.find((a) => a.id === m.id)?.total ?? 0;
            return (
              <motion.button
                key={m.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => setModule(m.id)}
                className="group relative overflow-hidden rounded-xl border border-[#b14dff]/20 bg-gradient-to-b from-[#16162e]/80 to-[#0e0e20]/90 p-5 text-left transition-all hover:-translate-y-1 hover:border-[#b14dff]/50"
                style={{ boxShadow: `0 0 22px ${hex}10` }}
              >
                <div
                  className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-40"
                  style={{ background: hex }}
                />
                {/* hover scanline sweep */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  style={{
                    backgroundImage: `linear-gradient(180deg, transparent, ${hex}18, transparent)`,
                    backgroundSize: "100% 60px",
                    backgroundRepeat: "no-repeat",
                    animation: "scanMove 2s linear infinite",
                  }}
                />
                <div className="relative flex items-start justify-between">
                  <div
                    className="grid h-12 w-12 place-items-center rounded-xl border transition-transform group-hover:scale-110"
                    style={{
                      borderColor: `${hex}66`,
                      background: `${hex}14`,
                      color: hex,
                    }}
                  >
                    <Icon name={m.icon} size={22} />
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className="rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em]"
                      style={{
                        borderColor: `${hex}44`,
                        color: hex,
                      }}
                    >
                      {m.shortLabel}
                    </span>
                    {total > 0 && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[8px] font-mono font-bold"
                        style={{
                          background: `${hex}22`,
                          color: hex,
                        }}
                      >
                        {total} ev
                      </span>
                    )}
                  </div>
                </div>
                <h3
                  className="relative mt-4 font-display text-base font-bold uppercase tracking-[0.12em]"
                  style={{ color: hex }}
                >
                  {m.label}
                </h3>
                <p className="relative mt-1 text-xs text-muted-foreground">
                  {m.description}
                </p>
                <div className="relative mt-4 flex items-center gap-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground transition-colors group-hover:text-foreground">
                  Acessar
                  <Icon
                    name="ArrowRight"
                    size={12}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* RECENT HISTORY PREVIEW (compact) */}
      <NeonCard accent="purple" className="p-5">
        <NeonHeader
          title="Histórico Neural"
          accent="purple"
          subtitle="Últimos eventos registrados (feed global)"
          icon={<Icon name="History" size={20} />}
        />
        <div className="mt-4 space-y-1.5">
          {recentLogs.length === 0 && (
            <div className="rounded-lg border border-dashed border-border/50 p-8 text-center text-sm text-muted-foreground">
              <Icon
                name="Database"
                size={28}
                className="mx-auto mb-2 opacity-50"
              />
              Nenhum evento registrado ainda. Comece a usar os módulos para
              alimentar o histórico.
            </div>
          )}
          {recentLogs.map((log: LogEntry) => {
            const m = MODULE_MAP[log.module as keyof typeof MODULE_MAP];
            const hex = m ? ACCENT_HEX[m.accent] : "#888";
            return (
              <div
                key={log.id}
                className="flex items-center gap-3 rounded-lg border border-border/40 bg-card/30 px-3 py-2"
              >
                <span
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md border text-[9px] font-bold"
                  style={{
                    borderColor: `${hex}55`,
                    background: `${hex}12`,
                    color: hex,
                  }}
                >
                  {log.module.slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-foreground">
                    {log.title}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {log.action} · {log.module}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {new Date(log.createdAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            );
          })}
        </div>
      </NeonCard>

      {/* FULL HISTORY MANAGER — filters + search + bulk delete */}
      <HistoryManager />

      {/* Hidden placeholder import for type-compat (kept to avoid breaking ModulePlaceholder usage elsewhere) */}
      <span className="hidden">
        <ModulePlaceholder module={MODULE_MAP.DASHBOARD} phase="" />
      </span>
    </div>
  );
}

/**
 * HeroActionButton — standardized primary action button for the dashboard hero.
 * Uses consistent padding (px-4 py-2.5), uniform icon size (14), accent-tinted
 * border + background, and a subtle hover lift. Optional `pulse` prop adds an
 * ambient glow (used for the Panic Button).
 */
const HERO_ACCENT: Record<
  "green" | "magenta" | "red" | "amber",
  { hex: string }
> = {
  green: { hex: "#2bff88" },
  magenta: { hex: "#ff2d95" },
  red: { hex: "#ff3b5c" },
  amber: { hex: "#ffb627" },
};

function HeroActionButton({
  onClick,
  accent,
  icon,
  label,
  pulse,
}: {
  onClick: () => void;
  accent: "green" | "magenta" | "red" | "amber";
  icon: string;
  label: string;
  pulse?: boolean;
}) {
  const { hex } = HERO_ACCENT[accent];
  return (
    <button
      onClick={onClick}
      className="btn-cyber group relative inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold uppercase tracking-[0.1em] transition-all hover:-translate-y-0.5 active:translate-y-0"
      style={{
        borderColor: `${hex}66`,
        background: `${hex}14`,
        color: hex,
        boxShadow: pulse
          ? `0 0 18px ${hex}33, inset 0 1px 0 ${hex}22`
          : `inset 0 1px 0 ${hex}18`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = `${hex}22`;
        e.currentTarget.style.borderColor = `${hex}aa`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = `${hex}14`;
        e.currentTarget.style.borderColor = `${hex}66`;
      }}
    >
      <Icon
        name={icon}
        size={14}
        className={pulse ? "animate-pulse-glow" : "transition-transform group-hover:scale-110"}
      />
      <span>{label}</span>
      {pulse && (
        <span
          className="pointer-events-none absolute -right-1 -top-1 flex h-2 w-2"
        >
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70"
            style={{ background: hex }}
          />
          <span
            className="relative inline-flex h-2 w-2 rounded-full"
            style={{ background: hex }}
          />
        </span>
      )}
    </button>
  );
}
