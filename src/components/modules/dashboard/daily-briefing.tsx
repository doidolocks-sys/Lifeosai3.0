"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";

interface BriefingResponse {
  briefing: string;
  totalActions: number;
  sections: number;
}

interface TodaySummary {
  totalActions: number;
  rotina: { pendingCount: number };
  prazo: { overdue: unknown[]; today: unknown[] };
  gastos: { overdue: unknown[]; today: unknown[] };
}

/**
 * DailyBriefing — natural-language AI morning briefing.
 *
 * User clicks "Gerar briefing" → POST /api/briefing → IA returns a 3-section
 * text (greeting + priorities + neural insight). The text fades in word-by-word
 * via an interval-driven counter. Footer shows accurate today counts.
 *
 * Empty state (glitch-empty) until first generation. Loading = 3 skeleton lines.
 */
export function DailyBriefing() {
  const qc = useQueryClient();
  const [briefing, setBriefing] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);

  // Footer stats — always shows accurate numbers from /api/today
  const { data: todayData } = useQuery<TodaySummary>({
    queryKey: ["today"],
    queryFn: async () => {
      const res = await fetch("/api/today");
      return res.json();
    },
    refetchOnWindowFocus: false,
  });

  const generate = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Falha ao gerar briefing");
      }
      return res.json() as Promise<BriefingResponse>;
    },
    onSuccess: (data) => {
      setBriefing(data.briefing);
      setGeneratedAt(Date.now());
      toast.success("Briefing gerado", {
        description:
          data.totalActions === 0
            ? "Nenhuma ação pendente hoje."
            : `${data.totalActions} ação(ões) priorizada(s).`,
      });
      // Invalidate today/logs so other panels reflect any DB writes
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (e: Error) => {
      toast.error("Erro no briefing", { description: e.message });
    },
  });

  return (
    <NeonCard accent="cyan" className="relative overflow-hidden p-5">
      {/* ambient gradient blob top-right */}
      <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#22e5ff]/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-16 -left-16 h-40 w-40 rounded-full bg-[#b14dff]/10 blur-3xl pointer-events-none" />

      <NeonHeader
        title="Briefing Diário"
        accent="cyan"
        subtitle="A IA sintetiza seu dia em texto natural"
        icon={<Icon name="Sparkles" size={20} className="text-[#22e5ff]" />}
        right={
          <div className="flex items-center gap-2">
            {generatedAt && <GeneratedAgo at={generatedAt} />}
            <Button
              onClick={() => generate.mutate()}
              disabled={generate.isPending}
              size="sm"
              className="btn-cyber border border-[#22e5ff]/50 bg-[#22e5ff]/15 text-[#22e5ff] hover:bg-[#22e5ff]/25 hover:text-[#22e5ff]"
            >
              <Icon
                name={generate.isPending ? "Loader2" : "Sparkles"}
                size={14}
                className={`mr-1.5 ${generate.isPending ? "animate-spin" : ""}`}
              />
              {generate.isPending ? "Sintetizando..." : "Gerar briefing"}
            </Button>
          </div>
        }
      />

      <div className="relative mt-4">
        <AnimatePresence mode="wait">
          {/* Loading skeleton */}
          {generate.isPending && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2 rounded-lg border border-[#22e5ff]/20 bg-[#22e5ff]/5 p-4"
            >
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-4 animate-pulse rounded bg-[#22e5ff]/15"
                  style={{ width: `${85 - i * 18}%` }}
                />
              ))}
            </motion.div>
          )}

          {/* Briefing result with typing effect */}
          {!generate.isPending && briefing && generatedAt && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-lg border border-[#22e5ff]/30 bg-gradient-to-br from-[#22e5ff]/8 to-[#b14dff]/5 p-4"
            >
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[#22e5ff]">
                  <Icon name="Cpu" size={12} />
                  <span className="text-[9px] font-semibold uppercase tracking-[0.25em]">
                    Briefing neural
                  </span>
                </div>
                <span className="font-mono text-[9px] text-muted-foreground">
                  {new Date(generatedAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <TypingText key={generatedAt} text={briefing} />
            </motion.div>
          )}

          {/* Empty state — before first generation */}
          {!generate.isPending && !briefing && (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="glitch-empty rounded-lg border border-dashed border-[#22e5ff]/40 bg-gradient-to-br from-[#22e5ff]/5 to-transparent p-8 text-center"
            >
              <Icon
                name="Sunrise"
                size={28}
                className="mx-auto mb-2 text-[#22e5ff]"
              />
              <p className="text-sm font-semibold text-[#22e5ff]">
                Nenhum briefing gerado hoje.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Clique para a IA priorizar seu dia.
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer — 3 stat chips derived from /api/today */}
      <div className="relative mt-4 grid grid-cols-3 gap-2">
        <StatChip
          label="Ações hoje"
          value={todayData?.totalActions ?? "—"}
          accent="#22e5ff"
          icon="CalendarClock"
        />
        <StatChip
          label="Prioridades"
          value={
            todayData
              ? (todayData.prazo.overdue.length +
                  todayData.prazo.today.length +
                  todayData.gastos.overdue.length +
                  todayData.gastos.today.length +
                  todayData.rotina.pendingCount)
              : "—"
          }
          accent="#ffb627"
          icon="Target"
        />
        <StatChip
          label="Insight"
          value={briefing ? "AI" : "—"}
          accent="#b14dff"
          icon="BrainCircuit"
        />
      </div>
    </NeonCard>
  );
}

// ===== Sub-components =====

/**
 * TypingText — renders `text` word-by-word via setInterval.
 * Uses key-remount pattern: parent passes `key={generatedAt}` so each new
 * briefing remounts this with visibleCount=0, avoiding setState-in-effect.
 *
 * Tick interval: 40ms. Increment per tick is dynamic so total animation is
 * ~1.2s regardless of length (step = max(1, ceil(N/30))).
 */
function TypingText({ text }: { text: string }) {
  const tokens = useMemo(() => text.split(/(\s+)/), [text]);
  const [visibleCount, setVisibleCount] = useState(0);

  // Compute step so total animation ≈ 1.2s (30 ticks @ 40ms)
  const step = Math.max(1, Math.ceil(tokens.length / 30));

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

  const done = visibleCount >= tokens.length;

  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
      {tokens.slice(0, visibleCount).join("")}
      {!done && (
        <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[#22e5ff]/80 align-middle" />
      )}
    </div>
  );
}

/**
 * GeneratedAgo — LiveClock-style "gerado há X min" indicator.
 * Re-renders every 30s to keep the "X min" label fresh.
 */
function GeneratedAgo({ at }: { at: number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const diffMs = Date.now() - at;
  const diffMin = Math.max(0, Math.floor(diffMs / 60_000));
  const label =
    diffMin === 0
      ? "agora"
      : diffMin === 1
        ? "há 1 min"
        : `há ${diffMin} min`;

  return (
    <span
      className="hidden items-center gap-1 rounded-full border border-[#22e5ff]/30 bg-[#22e5ff]/8 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#22e5ff] sm:inline-flex"
      title={`Briefing gerado em ${new Date(at).toLocaleTimeString("pt-BR")}`}
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22e5ff]" />
      {label}
    </span>
  );
}

function StatChip({
  label,
  value,
  accent,
  icon,
}: {
  label: string;
  value: number | string;
  accent: string;
  icon: string;
}) {
  return (
    <div
      className="rounded-lg border bg-card/30 px-3 py-2"
      style={{
        borderColor: `${accent}33`,
        boxShadow: `0 0 12px ${accent}10`,
      }}
    >
      <div className="flex items-center gap-1.5">
        <Icon name={icon} size={11} style={{ color: accent }} />
        <span
          className="text-[9px] font-semibold uppercase tracking-[0.18em]"
          style={{ color: accent }}
        >
          {label}
        </span>
      </div>
      <div
        className="mt-1 font-mono text-base font-bold"
        style={{ color: accent }}
      >
        {value}
      </div>
    </div>
  );
}
