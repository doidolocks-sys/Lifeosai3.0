"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { NeonMultiLineChart, NeonPieChart } from "@/components/cyber/charts/neon-charts";
import { useNavStore } from "@/store/nav";
import { MODULES, MODULE_MAP, ACCENT_HEX } from "@/lib/modules";
import { dayKey } from "@/lib/date";

interface LogEntry {
  id: string;
  module: string;
  action: string;
  title: string;
  createdAt: string;
}

type Period = "7d" | "30d" | "90d";

const PERIOD_DAYS: Record<Period, number> = { "7d": 7, "30d": 30, "90d": 90 };

/**
 * Neural Activity Panel — rich recharts visualization of module activity.
 * User can switch between 7d / 30d / 90d windows. Line chart shows daily event
 * counts per module; pie chart shows the total breakdown.
 */
export function NeuralActivityPanel() {
  const setModule = useNavStore((s) => s.setModule);
  const [view, setView] = useState<"line" | "pie">("line");
  const [period, setPeriod] = useState<Period>("7d");

  const { data: logData } = useQuery<{ logs: LogEntry[] }>({
    queryKey: ["logs", "neural-activity"],
    queryFn: async () => {
      const res = await fetch("/api/log?limit=1000");
      return res.json();
    },
  });
  const allLogs = logData?.logs ?? [];

  const days = PERIOD_DAYS[period];

  // Build per-day list for the chosen period
  const periodDays = useMemo(() => {
    return Array.from({ length: days }).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (days - 1 - i));
      return dayKey(d);
    });
  }, [days]);

  const moduleIds = MODULES.map((m) => m.id).filter((id) => id !== "DASHBOARD");

  // Line chart data: one row per day, one column per module
  const lineData = useMemo(() => {
    return periodDays.map((day) => {
      const row: Record<string, unknown> = {
        // For 7d: show MM-DD. For 30d: show DD. For 90d: show DD/MM (less granular).
        label:
          days <= 7
            ? day.slice(5)
            : days <= 30
              ? day.slice(8)
              : day.slice(5),
        fullDate: day,
      };
      for (const modId of moduleIds) {
        row[modId] = allLogs.filter((l) => {
          if (l.module !== modId) return false;
          return l.createdAt.slice(0, 10) === day;
        }).length;
      }
      return row;
    });
  }, [periodDays, allLogs, moduleIds, days]);

  // Series config
  const series = moduleIds.map((id) => ({
    key: id,
    label: MODULE_MAP[id].shortLabel,
    color: ACCENT_HEX[MODULE_MAP[id].accent],
  }));

  // Pie chart data: total events per module over the chosen period
  const pieData = useMemo(() => {
    const sinceIso = periodDays[0]; // YYYY-MM-DD
    return moduleIds
      .map((id) => {
        const total = allLogs.filter((l) => {
          if (l.module !== id) return false;
          return l.createdAt.slice(0, 10) >= sinceIso;
        }).length;
        return {
          name: MODULE_MAP[id].shortLabel,
          value: total,
          color: ACCENT_HEX[MODULE_MAP[id].accent],
          moduleId: id,
        };
      })
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [allLogs, moduleIds, periodDays]);

  const totalPeriod = pieData.reduce((a, b) => a + b.value, 0);
  const peakDay = lineData.reduce(
    (max, row) => {
      const sum = moduleIds.reduce((a, id) => a + (Number(row[id]) || 0), 0);
      return sum > max.value ? { value: sum, day: String(row.label) } : max;
    },
    { value: 0, day: "" }
  );

  // Daily average across period
  const dailyAvg = days > 0 ? (totalPeriod / days).toFixed(1) : "0";

  return (
    <NeonCard accent="purple" className="relative overflow-hidden p-5">
      <div className="absolute -right-20 -top-20 h-48 w-48 rounded-full bg-[#b14dff]/8 blur-3xl" />
      <NeonHeader
        title={`Atividade Neural (${period})`}
        accent="purple"
        subtitle={`Eventos registrados por módulo nos últimos ${days} dias`}
        icon={<Icon name="Activity" size={20} />}
        right={
          <div className="flex items-center gap-2">
            {/* Period filter */}
            <div className="flex rounded-lg border border-border/40 bg-card/30 p-0.5">
              {(["7d", "30d", "90d"] as Period[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`rounded px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition-all ${
                    period === p
                      ? "bg-[#b14dff]/20 text-[#b14dff]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  aria-label={`Filtrar últimos ${p}`}
                  aria-pressed={period === p}
                >
                  {p}
                </button>
              ))}
            </div>
            {/* View toggle */}
            <div className="flex rounded-lg border border-border/40 bg-card/30 p-0.5">
              <button
                onClick={() => setView("line")}
                className={`rounded px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-all ${
                  view === "line"
                    ? "bg-[#b14dff]/20 text-[#b14dff]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-pressed={view === "line"}
              >
                <Icon name="LineChart" size={11} className="mr-1 inline" />
                Linha
              </button>
              <button
                onClick={() => setView("pie")}
                className={`rounded px-2 py-1 text-[10px] font-semibold uppercase tracking-wider transition-all ${
                  view === "pie"
                    ? "bg-[#b14dff]/20 text-[#b14dff]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-pressed={view === "pie"}
              >
                <Icon name="PieChart" size={11} className="mr-1 inline" />
                Pizza
              </button>
            </div>
          </div>
        }
      />

      {/* Stats row */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-[#b14dff]/20 bg-[#b14dff]/5 px-2 py-2 text-center">
          <div className="font-mono text-lg font-bold text-[#b14dff]">
            {totalPeriod}
          </div>
          <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
            Total {period}
          </div>
        </div>
        <div className="rounded-lg border border-[#22e5ff]/20 bg-[#22e5ff]/5 px-2 py-2 text-center">
          <div className="font-mono text-lg font-bold text-[#22e5ff]">
            {pieData.length}
          </div>
          <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
            Módulos ativos
          </div>
        </div>
        <div className="rounded-lg border border-[#2bff88]/20 bg-[#2bff88]/5 px-2 py-2 text-center">
          <div className="font-mono text-lg font-bold text-[#2bff88]">
            {dailyAvg}
          </div>
          <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
            Média/dia
          </div>
        </div>
        <div className="rounded-lg border border-[#ffb627]/20 bg-[#ffb627]/5 px-2 py-2 text-center">
          <div className="font-mono text-lg font-bold text-[#ffb627]">
            {peakDay.value}
          </div>
          <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
            Pico ({peakDay.day})
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="mt-4">
        {totalPeriod === 0 ? (
          <div className="grid place-items-center rounded-lg border border-dashed border-border/40 p-8 text-center">
            <Icon
              name="Activity"
              size={28}
              className="mb-2 text-muted-foreground/50"
            />
            <p className="text-sm text-muted-foreground">
              Nenhum evento nos últimos {days} dias.
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground/70">
              Comece a usar os módulos para gerar atividade neural.
            </p>
          </div>
        ) : view === "line" ? (
          <NeonMultiLineChart data={lineData} series={series} height={240} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NeonPieChart data={pieData} height={200} />
            <div className="space-y-1">
              {pieData.map((d) => (
                <motion.button
                  key={d.moduleId}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  onClick={() => setModule(d.moduleId as never)}
                  className="group flex w-full items-center gap-2 rounded-lg border border-border/40 bg-card/30 px-3 py-1.5 transition-all hover:bg-card/50"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      background: d.color,
                      boxShadow: `0 0 6px ${d.color}`,
                    }}
                  />
                  <span className="flex-1 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: d.color }}>
                    {d.name}
                  </span>
                  <span className="font-mono text-xs text-foreground">
                    {d.value}
                  </span>
                  <span className="font-mono text-[9px] text-muted-foreground">
                    ({totalPeriod > 0 ? Math.round((d.value / totalPeriod) * 100) : 0}%)
                  </span>
                  <Icon
                    name="ArrowRight"
                    size={10}
                    className="text-muted-foreground transition-transform group-hover:translate-x-1"
                  />
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex justify-between text-[9px] uppercase tracking-wider text-muted-foreground">
        <span>{days} dias atrás</span>
        <span>hoje · {dayKey()}</span>
      </div>
    </NeonCard>
  );
}
