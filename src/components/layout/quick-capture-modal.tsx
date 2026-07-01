"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useUIStore } from "@/store/ui";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Icon } from "@/components/cyber/icon";
import { useNavStore } from "@/store/nav";
import { ACCENT_HEX } from "@/lib/modules";
import { cn } from "@/lib/utils";
import { playSound } from "@/lib/sounds";

interface QuickCaptureResult {
  module: "ROTINA" | "PRAZO" | "FLEXIVEL" | "BILL";
  entity: Record<string, unknown>;
  confidence: "high" | "medium" | "low";
  rationale: string;
  navigateUrl: string;
}

const MODULE_META: Record<
  QuickCaptureResult["module"],
  { accent: keyof typeof ACCENT_HEX; label: string; icon: string }
> = {
  ROTINA: { accent: "green", label: "Rotina Diária", icon: "Repeat" },
  PRAZO: { accent: "amber", label: "Tarefas com Prazo", icon: "CalendarClock" },
  FLEXIVEL: { accent: "cyan", label: "Tarefas Flexíveis", icon: "Waves" },
  BILL: { accent: "red", label: "Contas a Pagar", icon: "Wallet" },
};

const CONFIDENCE_META: Record<
  QuickCaptureResult["confidence"],
  { label: string; color: string }
> = {
  high: { label: "Alta confiança", color: "#2bff88" },
  medium: { label: "Confiança média", color: "#ffb627" },
  low: { label: "Baixa confiança", color: "#ff3b5c" },
};

const EXAMPLES = [
  "Reunião com João amanhã às 14h",
  "Pagar conta de luz R$ 150,50 até sexta",
  "Estudar inglês 30min todo dia",
  "Trocar óleo do carro a cada 90 dias",
  "Médico dia 15/06 às 9h",
  "Ler 10 páginas antes de dormir",
];

/**
 * QuickCaptureModal — global AI-powered capture overlay.
 *
 * Opened via Ctrl/Cmd+J. User types one phrase; the AI routes it to the
 * right module (ROTINA / PRAZO / FLEXIVEL / BILL), creates the entity, and
 * the modal shows a confirmation card with the chosen module, confidence
 * indicator, and a "Ver no módulo" CTA.
 *
 * Designed for frictionless "thought → captured" UX. The modal stays open
 * after each capture so the user can chain multiple captures (press Enter
 * to submit, Shift+Enter for newline).
 */
export function QuickCaptureModal() {
  const open = useUIStore((s) => s.quickCaptureOpen);
  const setOpen = useUIStore((s) => s.setQuickCaptureOpen);
  const qc = useQueryClient();
  const setModule = useNavStore((s) => s.setModule);

  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QuickCaptureResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Focus textarea when modal opens
  useEffect(() => {
    if (open) {
      // tiny delay so the modal mounts before focus
      const t = setTimeout(() => textareaRef.current?.focus(), 80);
      return () => clearTimeout(t);
    } else {
      // reset state when closed
      setText("");
      setLoading(false);
      setResult(null);
      setError(null);
    }
  }, [open]);

  // Cycle through example placeholders
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  useEffect(() => {
    if (!open || text.length > 0) return;
    const t = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % EXAMPLES.length);
    }, 3500);
    return () => clearInterval(t);
  }, [open, text.length]);

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/quick-capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro ao capturar.");
        return;
      }
      setResult(data as QuickCaptureResult);
      setText("");
      // invalidate all relevant query keys
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["today"] });
      qc.invalidateQueries({ queryKey: ["streaks"] });
      playSound.capture();
      toast.success("✓ Captura neural concluída", {
        description: `Enviado para ${MODULE_META[data.module].label}`,
        duration: 2500,
      });
      // keep focus on textarea for chained capture
      setTimeout(() => textareaRef.current?.focus(), 100);
    } catch (err) {
      setError((err as Error).message ?? "Erro de rede.");
      playSound.error();
    } finally {
      setLoading(false);
    }
  }

  function handleNavigate() {
    if (!result) return;
    // Map module back to nav store id
    const navMap: Record<QuickCaptureResult["module"], string> = {
      ROTINA: "ROTINA",
      PRAZO: "PRAZO",
      FLEXIVEL: "FLEXIVEL",
      BILL: "GASTOS",
    };
    setModule(navMap[result.module] as never);
    setOpen(false);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-start justify-center bg-black/70 px-3 pt-[12vh] backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.97 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl"
          >
            <div className="relative overflow-hidden rounded-2xl border border-[#22e5ff]/40 bg-gradient-to-b from-[#0e0e20]/95 to-[#070716]/98 shadow-[0_0_48px_rgba(34,229,255,0.18)]">
              {/* ambient gradient blobs */}
              <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#22e5ff]/12 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-[#b14dff]/10 blur-3xl" />

              {/* header */}
              <div className="relative flex items-center justify-between border-b border-[#22e5ff]/15 bg-[#22e5ff]/5 px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="relative grid h-9 w-9 place-items-center rounded-lg border border-[#22e5ff]/50 bg-[#22e5ff]/10 text-[#22e5ff]">
                    <Icon name="Zap" size={18} className="animate-pulse-glow" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-[#22e5ff]">
                      Quick Capture Neural
                    </h3>
                    <p className="text-[10px] text-muted-foreground">
                      Digite qualquer coisa · a IA decide onde guardar
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <kbd className="hidden rounded border border-[#22e5ff]/30 bg-[#22e5ff]/5 px-1.5 py-0.5 font-mono text-[9px] text-[#22e5ff]/70 sm:inline-block">
                    Ctrl+J
                  </kbd>
                  <button
                    onClick={() => setOpen(false)}
                    aria-label="Fechar quick capture"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-[#ff3b5c]/30 bg-[#ff3b5c]/5 text-[#ff3b5c]/80 transition-colors hover:bg-[#ff3b5c]/15 hover:text-[#ff3b5c]"
                  >
                    <Icon name="X" size={14} />
                  </button>
                </div>
              </div>

              {/* body */}
              <div className="relative p-5">
                <form onSubmit={handleSubmit}>
                  <div className="relative">
                    <textarea
                      ref={textareaRef}
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSubmit();
                        }
                      }}
                      maxLength={500}
                      rows={3}
                      disabled={loading}
                      placeholder={`ex: ${EXAMPLES[placeholderIdx]}`}
                      className="w-full resize-none rounded-lg border border-[#22e5ff]/30 bg-[#0b0b1c]/70 px-4 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-[#22e5ff]/70 focus:outline-none focus:ring-2 focus:ring-[#22e5ff]/20 disabled:opacity-50"
                    />
                    <div className="absolute bottom-2 right-3 font-mono text-[9px] text-muted-foreground/50">
                      {text.length}/500
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <Icon name="CornerDownLeft" size={11} className="text-[#22e5ff]/60" />
                      <span>
                        <kbd className="font-mono text-[#22e5ff]/80">Enter</kbd> captura ·{" "}
                        <kbd className="font-mono text-[#22e5ff]/80">Shift+Enter</kbd> quebra linha
                      </span>
                    </div>
                    <button
                      type="submit"
                      disabled={loading || !text.trim()}
                      className="btn-cyber flex items-center gap-2 rounded-lg border border-[#22e5ff]/60 bg-[#22e5ff]/15 px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#22e5ff] transition-all hover:bg-[#22e5ff]/25 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {loading ? (
                        <>
                          <Icon name="Loader2" size={13} className="animate-spin" />
                          Roteando…
                        </>
                      ) : (
                        <>
                          <Icon name="Sparkles" size={13} />
                          Capturar
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* error */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="mt-3 flex items-start gap-2 rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 px-3 py-2 text-xs text-[#ff3b5c]"
                    >
                      <Icon name="AlertTriangle" size={14} className="mt-px shrink-0" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* loading skeleton */}
                <AnimatePresence>
                  {loading && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-3 overflow-hidden"
                    >
                      <div className="rounded-lg border border-[#22e5ff]/20 bg-[#0b0b1c]/50 p-4">
                        <div className="mb-3 flex items-center gap-2">
                          <Icon name="Cpu" size={12} className="animate-pulse text-[#22e5ff]" />
                          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#22e5ff]/70">
                            Neural routing…
                          </span>
                        </div>
                        <div className="space-y-2">
                          <div className="h-2 w-3/4 animate-pulse rounded bg-[#22e5ff]/20" />
                          <div className="h-2 w-1/2 animate-pulse rounded bg-[#22e5ff]/15" />
                          <div className="h-2 w-2/3 animate-pulse rounded bg-[#22e5ff]/10" />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* result */}
                <AnimatePresence>
                  {result && !loading && (
                    <ResultCard
                      result={result}
                      onNavigate={handleNavigate}
                      onDismiss={() => setResult(null)}
                    />
                  )}
                </AnimatePresence>

                {/* pro tip */}
                {!result && !loading && !error && (
                  <div className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-[#b14dff]/30 bg-[#b14dff]/5 px-3 py-2">
                    <Icon name="Lightbulb" size={12} className="mt-0.5 shrink-0 text-[#ffb627]" />
                    <p className="text-[10px] leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-[#ffb627]">Dica:</span>{" "}
                      Quick Capture é para uma única ideia. Para colar listas
                      longas, use <span className="font-semibold text-[#2bff88]">Importar via IA</span>{" "}
                      no Dashboard.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ResultCard({
  result,
  onNavigate,
  onDismiss,
}: {
  result: QuickCaptureResult;
  onNavigate: () => void;
  onDismiss: () => void;
}) {
  const meta = MODULE_META[result.module];
  const conf = CONFIDENCE_META[result.confidence];
  const hex = ACCENT_HEX[meta.accent];
  const entityTitle =
    result.module === "BILL"
      ? String((result.entity as { label?: string }).label ?? "")
      : String((result.entity as { title?: string }).title ?? "");

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      className="mt-3 overflow-hidden rounded-lg border bg-[#0b0b1c]/80"
      style={{ borderColor: `${hex}55` }}
    >
      {/* top bar */}
      <div
        className="flex items-center justify-between border-b px-3 py-2"
        style={{ borderColor: `${hex}33`, background: `${hex}10` }}
      >
        <div className="flex items-center gap-2">
          <span
            className="grid h-6 w-6 place-items-center rounded-md border"
            style={{
              borderColor: `${hex}66`,
              background: `${hex}18`,
              color: hex,
            }}
          >
            <Icon name={meta.icon} size={12} />
          </span>
          <span
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em]"
            style={{ color: hex }}
          >
            ✓ {result.module}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: conf.color, boxShadow: `0 0 6px ${conf.color}` }}
          />
          <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            {conf.label}
          </span>
        </div>
      </div>

      {/* body */}
      <div className="px-4 py-3">
        <div className="mb-2">
          <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/60">
            Entidade criada
          </div>
          <div className="mt-0.5 text-sm font-semibold text-foreground">
            {entityTitle || "—"}
          </div>
        </div>

        {/* fields preview */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {Object.entries(result.entity)
            .filter(([k]) => !["id", "createdAt", "updatedAt"].includes(k))
            .slice(0, 5)
            .map(([k, v]) => (
              <span
                key={k}
                className="rounded-md border px-1.5 py-0.5 font-mono text-[9px]"
                style={{
                  borderColor: `${hex}33`,
                  background: `${hex}0a`,
                  color: hex,
                }}
              >
                {k}={formatValue(v)}
              </span>
            ))}
        </div>

        {/* rationale */}
        {result.rationale && (
          <div className="mb-3 flex items-start gap-1.5 text-[10px] text-muted-foreground">
            <Icon name="BrainCircuit" size={11} className="mt-px shrink-0 text-[#b14dff]" />
            <span className="italic">{result.rationale}</span>
          </div>
        )}

        {/* actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={onNavigate}
            className="btn-cyber flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-bold uppercase tracking-[0.15em] transition-all hover:translate-y-px"
            style={{
              borderColor: `${hex}66`,
              background: `${hex}15`,
              color: hex,
            }}
          >
            <Icon name="ArrowUpRight" size={12} />
            Ver no módulo
          </button>
          <button
            onClick={onDismiss}
            className="rounded-lg border border-border/40 bg-card/30 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground"
          >
            Continuar capturando
          </button>
        </div>
      </div>
    </motion.div>
  );
}

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (typeof v === "number") return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string") {
    // try ISO date
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    return v.length > 24 ? v.slice(0, 23) + "…" : v;
  }
  return String(v).slice(0, 24);
}
