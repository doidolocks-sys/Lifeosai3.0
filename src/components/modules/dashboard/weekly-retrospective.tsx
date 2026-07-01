"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Icon } from "@/components/cyber/icon";
import { Button } from "@/components/ui/button";

interface RetroResponse {
  retro: string;
  stats: {
    totalEvents: number;
    moduleCounts: Record<string, number>;
    routineDone: number;
    routineSkip: number;
    moodCount: number;
    billsPaid: number;
    totalPaid: number;
    activitiesDone: number;
  };
  period: { start: string; end: string };
}

/**
 * WeeklyRetrospective — AI-generated 7-day cross-module analysis.
 *
 * Renders as a NeonCard on the dashboard. User clicks "Gerar retrospectiva"
 * to call /api/retrospective which aggregates 7d of logs + LLM-generates a
 * natural-language retrospective with: overview, patterns, achievements,
 * and a focus for next week.
 *
 * The result is shown with a typing animation (key-remount pattern to avoid
 * setState-in-effect lint rule). Stats chips at the bottom show the raw data
 * the AI used.
 */
export function WeeklyRetrospective() {
  const [retro, setRetro] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);
  const [period, setPeriod] = useState<{ start: string; end: string } | null>(null);
  const [stats, setStats] = useState<RetroResponse["stats"] | null>(null);
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/retrospective", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao gerar retrospectiva.");
      return data as RetroResponse;
    },
    onSuccess: (data) => {
      setRetro(data.retro);
      setGeneratedAt(Date.now());
      setPeriod(data.period);
      setStats(data.stats);
      toast.success("Retrospectiva neural gerada", {
        description: `${data.stats.totalEvents} eventos analisados`,
        duration: 2500,
      });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (err: Error) => {
      toast.error("Falha na retrospectiva", { description: err.message });
    },
  });

  return (
    <NeonCard accent="purple" className="relative overflow-hidden p-5">
      {/* ambient blobs */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#b14dff]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-[#22e5ff]/8 blur-3xl" />

      <NeonHeader
        title="Retrospectiva Semanal"
        accent="purple"
        subtitle="A IA analisa seus últimos 7 dias e identifica padrões cross-módulo"
        icon={<Icon name="CalendarRange" size={20} className="animate-pulse-glow" />}
        right={
          <div className="flex items-center gap-2">
            {generatedAt && (
              <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                {new Date(generatedAt).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
            <Button
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending}
              className="btn-cyber border border-[#b14dff]/60 bg-[#b14dff]/15 text-[#b14dff] hover:bg-[#b14dff]/25"
              size="sm"
            >
              {mutation.isPending ? (
                <>
                  <Icon name="Loader2" size={12} className="mr-1.5 animate-spin" />
                  Analisando…
                </>
              ) : (
                <>
                  <Icon name="Sparkles" size={12} className="mr-1.5" />
                  {retro ? "Regenerar" : "Gerar retrospectiva"}
                </>
              )}
            </Button>
          </div>
        }
      />

      <div className="relative mt-4">
        <AnimatePresence mode="wait">
          {mutation.isPending && !retro && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2 rounded-lg border border-[#b14dff]/20 bg-[#0b0b1c]/50 p-4"
            >
              <div className="mb-3 flex items-center gap-2">
                <Icon name="Cpu" size={12} className="animate-pulse text-[#b14dff]" />
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#b14dff]/70">
                  Analisando 7 dias de atividade…
                </span>
              </div>
              <div className="h-2 w-3/4 animate-pulse rounded bg-[#b14dff]/20" />
              <div className="h-2 w-5/6 animate-pulse rounded bg-[#b14dff]/15" />
              <div className="h-2 w-2/3 animate-pulse rounded bg-[#b14dff]/10" />
              <div className="h-2 w-4/5 animate-pulse rounded bg-[#b14dff]/10" />
            </motion.div>
          )}

          {retro && !mutation.isPending && (
            <motion.div
              key={generatedAt}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <div className="relative overflow-hidden rounded-lg border border-[#b14dff]/30 bg-gradient-to-br from-[#b14dff]/8 to-[#22e5ff]/5 p-4">
                {/* badge */}
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[#b14dff]">
                    <Icon name="BrainCircuit" size={12} />
                    <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.25em]">
                      Retro neural · 7d
                    </span>
                  </div>
                  {period && (
                    <span className="font-mono text-[9px] text-muted-foreground">
                      {formatDate(period.start)} → {formatDate(period.end)}
                    </span>
                  )}
                </div>
                <TypingText key={generatedAt ?? "empty"} text={retro} />
              </div>

              {/* stats chips */}
              {stats && (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StatChip
                    label="Eventos"
                    value={String(stats.totalEvents)}
                    color="#b14dff"
                    icon="Activity"
                  />
                  <StatChip
                    label="Rotina ✓"
                    value={String(stats.routineDone)}
                    color="#2bff88"
                    icon="CheckCheck"
                  />
                  <StatChip
                    label="Humor"
                    value={String(stats.moodCount)}
                    color="#ff2d95"
                    icon="HeartPulse"
                  />
                  <StatChip
                    label="Contas pagas"
                    value={`R$ ${stats.totalPaid.toFixed(0)}`}
                    color="#ff3b5c"
                    icon="Wallet"
                  />
                </div>
              )}
            </motion.div>
          )}

          {!retro && !mutation.isPending && (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="glitch-empty rounded-lg border border-dashed border-[#b14dff]/40 bg-gradient-to-br from-[#b14dff]/5 to-transparent p-8 text-center"
            >
              <Icon
                name="CalendarRange"
                size={28}
                className="mx-auto mb-2 text-[#b14dff] glow-pulse-amber rounded-full p-1"
              />
              <p className="text-sm font-semibold text-[#b14dff]">
                Nenhuma retrospectiva gerada ainda.
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Clique em &ldquo;Gerar retrospectiva&rdquo; para a IA analisar
                seus últimos 7 dias e identificar padrões cross-módulo.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </NeonCard>
  );
}

/**
 * TypingText — animates text reveal word-by-word.
 * Uses key-remount pattern (parent passes `key={generatedAt}` so this
 * component remounts fresh on each new generation, avoiding setState-in-effect).
 */
function TypingText({ text }: { text: string }) {
  const tokens = useMemo(() => text.split(/(\s+)/), [text]);
  const [visibleCount, setVisibleCount] = useState(0);

  // Dynamic step so total animation ≈ 1.5s regardless of length
  const step = Math.max(1, Math.ceil(tokens.length / 40));

  useEffect(() => {
    if (tokens.length === 0) return;
    const id = setInterval(() => {
      setVisibleCount((c) => {
        if (c >= tokens.length) {
          clearInterval(id);
          return c;
        }
        return Math.min(c + step, tokens.length);
      });
    }, 40);
    return () => clearInterval(id);
  }, [tokens, step]);

  const visible = tokens.slice(0, visibleCount).join("");
  const isDone = visibleCount >= tokens.length;

  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
      {visible}
      {!isDone && (
        <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-[#b14dff] align-middle" />
      )}
    </div>
  );
}

function StatChip({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: string;
  color: string;
  icon: string;
}) {
  return (
    <div
      className="flex items-center gap-2 rounded-lg border bg-[#0b0b1c]/50 px-2.5 py-1.5"
      style={{ borderColor: `${color}33` }}
    >
      <span
        className="grid h-6 w-6 shrink-0 place-items-center rounded-md border"
        style={{
          borderColor: `${color}55`,
          background: `${color}14`,
          color,
        }}
      >
        <Icon name={icon} size={11} />
      </span>
      <div className="min-w-0">
        <div
          className="font-mono text-[11px] font-bold leading-tight"
          style={{ color }}
        >
          {value}
        </div>
        <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
}
