"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { MOOD_OPTIONS, MOOD_KEYS, type MoodKey } from "@/lib/humor";
import { useLog } from "@/hooks/use-log";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

interface MoodRecord {
  id: string;
  classification: string;
  intensity: number;
  trigger: string | null;
  reflection: string | null;
  createdAt: string;
}

export function HumorModule() {
  const qc = useQueryClient();
  const { log } = useLog();

  const { data, isLoading } = useQuery({
    queryKey: ["humor", "list"],
    queryFn: async () => {
      const res = await fetch("/api/humor?limit=200");
      return res.json();
    },
  });
  const moods: MoodRecord[] = data?.moods ?? [];

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/humor?id=${id}`, { method: "DELETE" });
    },
    onSuccess: async (_d, id) => {
      await log({
        module: "HUMOR",
        action: "DELETE",
        title: "Registro de humor removido",
        entityId: id,
        entityType: "MOOD",
      });
      qc.invalidateQueries({ queryKey: ["humor"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Registro removido.");
    },
  });

  const clearAll = useMutation({
    mutationFn: async () => {
      await fetch("/api/humor", { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "HUMOR",
        action: "DELETE",
        title: "Histórico de humor limpo",
      });
      qc.invalidateQueries({ queryKey: ["humor"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Todo o histórico de humor foi limpo.");
    },
  });

  // stats
  const byType = MOOD_KEYS.map((k) => ({
    key: k,
    count: moods.filter((m) => m.classification === k).length,
  }));
  const total = moods.length;
  const avgIntensity =
    total > 0
      ? (moods.reduce((a, m) => a + m.intensity, 0) / total).toFixed(1)
      : "—";

  return (
    <div className="space-y-5">
      <NeonCard accent="magenta" className="p-5">
        <NeonHeader
          title="Humor"
          accent="magenta"
          subtitle="Registro emocional · alimenta a IA do Dashboard"
          icon={<Icon name="HeartPulse" size={20} />}
          right={
            total > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="border border-[#ff3b5c]/40 text-[#ff3b5c] hover:bg-[#ff3b5c]/10"
                onClick={() => clearAll.mutate()}
              >
                <Icon name="Trash2" size={12} className="mr-1.5" />
                Limpar tudo
              </Button>
            ) : undefined
          }
        />

        {/* stats row */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label="Registros" value={String(total)} accent="#ff2d95" />
          <StatBox
            label="Intensidade média"
            value={String(avgIntensity)}
            accent="#b14dff"
          />
          <StatBox
            label="Mais comum"
            value={
              byType.sort((a, b) => b.count - a.count)[0]?.count
                ? MOOD_OPTIONS[byType[0].key].label
                : "—"
            }
            accent="#22e5ff"
          />
          <StatBox
            label="Último"
            value={
              moods[0]
                ? new Date(moods[0].createdAt).toLocaleDateString("pt-BR")
                : "—"
            }
            accent="#2bff88"
          />
        </div>

        {/* distribution */}
        <div className="mt-5">
          <div className="mb-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Distribuição por tipo
          </div>
          <div className="space-y-1.5">
            {byType.map((t) => {
              const opt = MOOD_OPTIONS[t.key];
              const pct = total > 0 ? (t.count / total) * 100 : 0;
              return (
                <div key={t.key} className="flex items-center gap-3">
                  <div className="flex w-28 shrink-0 items-center gap-2">
                    <Icon name={opt.icon} size={14} style={{ color: opt.hex }} />
                    <span className="text-xs" style={{ color: opt.hex }}>
                      {opt.label}
                    </span>
                  </div>
                  <div className="relative h-3 flex-1 overflow-hidden rounded-full border border-border/40 bg-card/40">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.6 }}
                      className="h-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${opt.hex}, ${opt.hex}88)`,
                        boxShadow: `0 0 12px ${opt.hex}88`,
                      }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-xs font-mono text-muted-foreground">
                    {t.count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </NeonCard>

      {/* history */}
      <NeonCard accent="magenta" className="p-5">
        <NeonHeader
          title="Registros"
          accent="magenta"
          subtitle="Histórico completo de humor"
          icon={<Icon name="List" size={20} />}
        />
        <div className="mt-4 max-h-[28rem] space-y-2 overflow-y-auto pr-1">
          {isLoading && (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-lg border border-border/30 bg-card/30"
                />
              ))}
            </div>
          )}
          {!isLoading && moods.length === 0 && (
            <div
              className="empty-state-container rounded-lg border border-dashed border-border/50"
              style={{ "--card-accent": "#ff2d95" } as React.CSSProperties}
            >
              <Icon
                name="HeartPulse"
                size={32}
                className="empty-icon mx-auto mb-2 text-[#ff2d95]"
              />
              <p className="empty-text glitch-empty text-sm text-muted-foreground">
                Nenhum humor registrado. Use o botão <strong>Humor</strong> no
                cabeçalho para registrar rapidamente.
              </p>
            </div>
          )}
          {moods.map((m) => {
            const opt =
              MOOD_OPTIONS[m.classification as MoodKey] ?? MOOD_OPTIONS.EQUILIBRADO;
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="neon-card-hover group flex items-start gap-3 rounded-lg border bg-card/30 p-3"
                style={{ "--card-accent": opt.hex, borderColor: `${opt.hex}33` } as React.CSSProperties}
              >
                <div
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border"
                  style={{
                    borderColor: `${opt.hex}66`,
                    background: `${opt.hex}14`,
                    color: opt.hex,
                  }}
                >
                  <Icon name={opt.icon} size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-sm font-semibold"
                      style={{ color: opt.hex }}
                    >
                      {opt.label}
                    </span>
                    <span className="rounded-full border border-border/40 px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                      {m.intensity}/10
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(m.createdAt).toLocaleString("pt-BR", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  {m.trigger && (
                    <div className="mt-1 text-xs text-foreground/80">
                      <span className="text-muted-foreground">Gatilho: </span>
                      {m.trigger}
                    </div>
                  )}
                  {m.reflection && (
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {m.reflection}
                    </div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="opacity-0 transition-opacity group-hover:opacity-100 text-[#ff3b5c] hover:bg-[#ff3b5c]/10"
                  onClick={() => remove.mutate(m.id)}
                >
                  <Icon name="Trash2" size={12} />
                </Button>
              </motion.div>
            );
          })}
        </div>
      </NeonCard>
    </div>
  );
}

function StatBox({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div
      className="rounded-lg border bg-card/30 p-3"
      style={{ borderColor: `${accent}33` }}
    >
      <div className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </div>
      <div
        className="mt-1 font-display text-xl font-bold"
        style={{ color: accent }}
      >
        {value}
      </div>
    </div>
  );
}
