"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { playSound } from "@/lib/sounds";
import { ACCENT_HEX } from "@/lib/modules";

// ===== Tab definition =====
type TabId = "BRIEFING" | "CAPTURAR" | "ESQUECI" | "ASSISTENTE";

interface TabDef {
  id: TabId;
  label: string;
  icon: string;
  accent: string; // hex color
}

const TABS: TabDef[] = [
  { id: "BRIEFING", label: "Briefing", icon: "Radio", accent: "#22e5ff" },
  { id: "CAPTURAR", label: "Capturar", icon: "Zap", accent: "#2bff88" },
  { id: "ESQUECI", label: "Esqueci", icon: "Search", accent: "#ffb627" },
  { id: "ASSISTENTE", label: "Assistente", icon: "Bot", accent: "#b14dff" },
];

// ===== API response types =====
interface BriefingResponse {
  briefing: string;
  totalActions: number;
  sections: number;
}

interface QuickCaptureResult {
  module: "ROTINA" | "PRAZO" | "FLEXIVEL" | "BILL";
  entity: Record<string, unknown>;
  confidence: "high" | "medium" | "low";
  rationale: string;
  navigateUrl: string;
}

interface ForgetResponse {
  result: string;
  itemsFound: number;
  context: string;
}

interface AssistantResponse {
  reply: string;
  actions: Array<{
    tool: string;
    args: Record<string, unknown>;
    label: string;
  }>;
  context: {
    routineTotal: number;
    routinePending: number;
    routineDone: number;
    prazoOverdue: number;
    billsPending: number;
    totalPendingBills: number;
    moodCount: number;
    moodAvgIntensity: string;
    activitiesPending: number;
    childAgeMonths: number | null;
  };
}

interface TodaySummary {
  totalActions: number;
  rotina: { pendingCount: number };
  prazo: { overdue: unknown[]; today: unknown[] };
  gastos: { overdue: unknown[]; today: unknown[] };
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

const CAPTURE_EXAMPLES = [
  "Reunião com João amanhã às 14h",
  "Pagar conta de luz R$ 150,50 até sexta",
  "Estudar inglês 30min todo dia",
  "Trocar óleo do carro a cada 90 dias",
  "Médico dia 15/06 às 9h",
  "Ler 10 páginas antes de dormir",
];

const SUGGESTIONS = [
  "Quantas tarefas pendentes tenho?",
  "Que contas vencem nos próximos 7 dias?",
  "O que está atrasado no sistema?",
  "Me dê um resumo do meu dia",
];

/**
 * AiCommandCenter — unified tabbed panel consolidating
 * Daily Briefing + Quick Capture + Forget Scanner + AI Assistant.
 */
export function AiCommandCenter() {
  const [activeTab, setActiveTab] = useState<TabId>("BRIEFING");
  const [online, setOnline] = useState(true);

  // Simple online check via /api/stats
  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch("/api/stats");
        setOnline(res.ok);
      } catch {
        setOnline(false);
      }
    };
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div data-command-center="">
    <NeonCard accent="cyan" className="relative overflow-hidden p-0">
      {/* Holo-border effect — animated multi-color gradient border */}
      <div className="pointer-events-none absolute inset-0 rounded-xl">
        <div
          className="absolute inset-0 rounded-xl opacity-40 animate-holo-border"
          style={{
            background:
              "conic-gradient(from var(--holo-angle, 0deg), #22e5ff, #b14dff, #ff2d95, #2bff88, #ffb627, #22e5ff)",
            mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            maskComposite: "exclude",
            WebkitMaskComposite: "xor",
            padding: "2px",
          }}
        />
      </div>

      {/* Ambient gradient blobs */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#22e5ff]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-[#b14dff]/10 blur-3xl" />

      {/* Header */}
      <div className="relative border-b border-[#22e5ff]/15 bg-[#22e5ff]/5 px-5 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg border border-[#22e5ff]/50 bg-[#22e5ff]/10 text-[#22e5ff]">
              <Icon name="Cpu" size={20} className="animate-pulse-glow" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold uppercase tracking-[0.2em] text-[#22e5ff] text-glow-cyan">
                AI Command Center
              </h2>
              <p className="text-[10px] text-muted-foreground">
                Central neural de inteligência artificial
              </p>
            </div>
          </div>
          {/* Status indicator */}
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${online ? "bg-[#2bff88] animate-pulse" : "bg-[#ff3b5c]"}`}
              style={{
                boxShadow: online
                  ? "0 0 8px rgba(43,255,136,0.6)"
                  : "0 0 8px rgba(255,59,92,0.6)",
              }}
            />
            <span
              className={`font-mono text-[9px] font-bold uppercase tracking-[0.2em] ${online ? "text-[#2bff88]" : "text-[#ff3b5c]"}`}
            >
              {online ? "Online" : "Offline"}
            </span>
          </div>
        </div>

        {/* Tab buttons */}
        <div className="relative mt-4 flex gap-1.5">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  playSound.click();
                }}
                className={`relative rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all ${
                  isActive
                    ? ""
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-white/5"
                }`}
                style={
                  isActive
                    ? {
                        borderColor: `${tab.accent}80`,
                        background: `${tab.accent}26`,
                        color: tab.accent,
                        boxShadow: `0 0 12px ${tab.accent}22`,
                      }
                    : undefined
                }
              >
                <Icon name={tab.icon} size={12} className="mr-1.5 inline-block align-[-2px]" />
                {tab.label}
                {/* Animated underline indicator */}
                {isActive && (
                  <motion.div
                    layoutId="cmd-center-tab"
                    className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full"
                    style={{
                      background: tab.accent,
                      boxShadow: `0 0 8px ${tab.accent}88`,
                    }}
                    transition={{ type: "spring", damping: 30, stiffness: 400 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="relative min-h-[200px] p-4">
        <AnimatePresence mode="wait">
          {activeTab === "BRIEFING" && (
            <TabPanel key="BRIEFING">
              <BriefingPanel />
            </TabPanel>
          )}
          {activeTab === "CAPTURAR" && (
            <TabPanel key="CAPTURAR">
              <CapturePanel />
            </TabPanel>
          )}
          {activeTab === "ESQUECI" && (
            <TabPanel key="ESQUECI">
              <ForgetPanel />
            </TabPanel>
          )}
          {activeTab === "ASSISTENTE" && (
            <TabPanel key="ASSISTENTE">
              <AssistantPanel />
            </TabPanel>
          )}
        </AnimatePresence>
      </div>
    </NeonCard>
    </div>
  );
}

// ===== Tab panel wrapper =====
function TabPanel({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
    >
      {children}
    </motion.div>
  );
}

// ===== BRIEFING TAB =====
function BriefingPanel() {
  const qc = useQueryClient();
  const [briefing, setBriefing] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);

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
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (e: Error) => {
      toast.error("Erro no briefing", { description: e.message });
    },
  });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[#22e5ff]">
          <Icon name="Sparkles" size={14} />
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
            Briefing Diário
          </span>
        </div>
        <div className="flex items-center gap-2">
          {generatedAt && <GeneratedAgo at={generatedAt} />}
          <button
            onClick={() => generate.mutate()}
            disabled={generate.isPending}
            className="btn-cyber flex items-center gap-1.5 rounded-lg border border-[#22e5ff]/50 bg-[#22e5ff]/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[#22e5ff] transition-all hover:bg-[#22e5ff]/25 disabled:opacity-50"
          >
            <Icon
              name={generate.isPending ? "Loader2" : "Sparkles"}
              size={12}
              className={generate.isPending ? "animate-spin" : ""}
            />
            {generate.isPending ? "Sintetizando..." : "Gerar briefing"}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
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
                className="h-3.5 animate-pulse rounded bg-[#22e5ff]/15"
                style={{ width: `${85 - i * 18}%` }}
              />
            ))}
          </motion.div>
        )}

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

        {!generate.isPending && !briefing && (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-lg border border-dashed border-[#22e5ff]/40 bg-gradient-to-br from-[#22e5ff]/5 to-transparent p-6 text-center"
          >
            <Icon
              name="Sunrise"
              size={24}
              className="mx-auto mb-2 text-[#22e5ff]"
            />
            <p className="text-xs font-semibold text-[#22e5ff]">
              Nenhum briefing gerado hoje.
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Clique para a IA priorizar seu dia.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stat chips */}
      <div className="mt-3 grid grid-cols-3 gap-2">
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
    </div>
  );
}

// ===== CAPTURAR TAB =====
function CapturePanel() {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [result, setResult] = useState<QuickCaptureResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Cycle example placeholders
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  useEffect(() => {
    if (text.length > 0) return;
    const t = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % CAPTURE_EXAMPLES.length);
    }, 3500);
    return () => clearInterval(t);
  }, [text.length]);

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
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["today"] });
      playSound.capture();
      toast.success("✓ Captura neural concluída", {
        description: `Enviado para ${MODULE_META[data.module as QuickCaptureResult["module"]].label}`,
        duration: 2500,
      });
      setTimeout(() => textareaRef.current?.focus(), 100);
    } catch (err) {
      setError((err as Error).message ?? "Erro de rede.");
      playSound.error();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-1.5 text-[#2bff88]">
        <Icon name="Zap" size={14} className="animate-pulse-glow" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
          Quick Capture Neural
        </span>
        <span className="ml-auto text-[9px] text-muted-foreground">
          Digite qualquer coisa · a IA decide onde guardar
        </span>
      </div>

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
            rows={2}
            disabled={loading}
            placeholder={`ex: ${CAPTURE_EXAMPLES[placeholderIdx]}`}
            className="w-full resize-none rounded-lg border border-[#2bff88]/30 bg-[#0b0b1c]/70 px-4 py-3 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-[#2bff88]/70 focus:outline-none focus:ring-2 focus:ring-[#2bff88]/20 disabled:opacity-50 transition-all"
          />
          <div className="absolute bottom-2 right-3 font-mono text-[9px] text-muted-foreground/50">
            {text.length}/500
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Icon name="CornerDownLeft" size={11} className="text-[#2bff88]/60" />
            <span>
              <kbd className="font-mono text-[#2bff88]/80">Enter</kbd> captura ·{" "}
              <kbd className="font-mono text-[#2bff88]/80">Shift+Enter</kbd> quebra linha
            </span>
          </div>
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="btn-cyber flex items-center gap-1.5 rounded-lg border border-[#2bff88]/60 bg-[#2bff88]/15 px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-[#2bff88] transition-all hover:bg-[#2bff88]/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {loading ? (
              <>
                <Icon name="Loader2" size={12} className="animate-spin" />
                Roteando…
              </>
            ) : (
              <>
                <Icon name="Sparkles" size={12} />
                Capturar
              </>
            )}
          </button>
        </div>
      </form>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-3 flex items-start gap-2 rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 px-3 py-2 text-xs text-[#ff3b5c]"
          >
            <Icon name="AlertTriangle" size={14} className="mt-px shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading skeleton */}
      <AnimatePresence>
        {loading && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden"
          >
            <div className="rounded-lg border border-[#2bff88]/20 bg-[#0b0b1c]/50 p-3">
              <div className="mb-2 flex items-center gap-2">
                <Icon name="Cpu" size={12} className="animate-pulse text-[#2bff88]" />
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#2bff88]/70">
                  Neural routing…
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-3/4 animate-pulse rounded bg-[#2bff88]/20" />
                <div className="h-2 w-1/2 animate-pulse rounded bg-[#2bff88]/15" />
                <div className="h-2 w-2/3 animate-pulse rounded bg-[#2bff88]/10" />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Result card */}
      <AnimatePresence>
        {result && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            className="mt-3 overflow-hidden rounded-lg border bg-[#0b0b1c]/80"
            style={{
              borderColor: `${ACCENT_HEX[MODULE_META[result.module].accent]}55`,
            }}
          >
            <CaptureResultContent result={result} onDismiss={() => setResult(null)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CaptureResultContent({
  result,
  onDismiss,
}: {
  result: QuickCaptureResult;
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
    <>
      {/* Top bar */}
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
      {/* Body */}
      <div className="px-3 py-2">
        <div className="mb-2">
          <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/60">
            Entidade criada
          </div>
          <div className="mt-0.5 text-sm font-semibold text-foreground">
            {entityTitle || "—"}
          </div>
        </div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {Object.entries(result.entity)
            .filter(([k]) => !["id", "createdAt", "updatedAt"].includes(k))
            .slice(0, 4)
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
        {result.rationale && (
          <div className="mb-2 flex items-start gap-1.5 text-[10px] text-muted-foreground">
            <Icon name="BrainCircuit" size={11} className="mt-px shrink-0 text-[#b14dff]" />
            <span className="italic">{result.rationale}</span>
          </div>
        )}
        <button
          onClick={onDismiss}
          className="rounded-lg border border-border/40 bg-card/30 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground"
        >
          Continuar capturando
        </button>
      </div>
    </>
  );
}

// ===== ESQUECI TAB =====
function ForgetPanel() {
  const [hint, setHint] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [itemsFound, setItemsFound] = useState<number | null>(null);
  const qc = useQueryClient();

  const analyze = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/forget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hint: hint || undefined }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Falha na análise neural");
      }
      return res.json() as Promise<ForgetResponse>;
    },
    onSuccess: (data) => {
      setResult(data.result);
      setItemsFound(data.itemsFound);
      toast.success("Análise neural concluída", {
        description:
          data.itemsFound === 0
            ? "Nada esquecido detectado."
            : `${data.itemsFound} categoria(s) com itens esquecidos.`,
      });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (e: Error) => {
      toast.error("Erro na análise", { description: e.message });
    },
  });

  return (
    <div>
      <div className="mb-3 flex items-center gap-1.5 text-[#ffb627]">
        <Icon name="Search" size={14} className={analyze.isPending ? "animate-spin" : ""} />
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
          Estou esquecendo?
        </span>
        <span className="ml-auto text-[9px] text-muted-foreground">
          A IA cruza TODOS os módulos
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          placeholder="Foco opcional (ex: tarefas da casa, contas da semana...)"
          className="flex-1 rounded-lg border border-[#ffb627]/30 bg-[#0b0b1c]/70 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-[#ffb627]/70 focus:outline-none focus:ring-2 focus:ring-[#ffb627]/20 transition-all"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !analyze.isPending) analyze.mutate();
          }}
        />
        <button
          onClick={() => analyze.mutate()}
          disabled={analyze.isPending}
          className="btn-cyber shrink-0 flex items-center gap-1.5 rounded-lg border border-[#ffb627]/50 bg-[#ffb627]/15 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.15em] text-[#ffb627] transition-all hover:bg-[#ffb627]/25 disabled:opacity-50"
        >
          <Icon
            name={analyze.isPending ? "Loader2" : "Radar"}
            size={12}
            className={analyze.isPending ? "animate-spin" : ""}
          />
          {analyze.isPending ? "Escaneando..." : "O que esqueci?"}
        </button>
      </div>

      <AnimatePresence>
        {analyze.isPending && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 12 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-lg border border-[#ffb627]/20 bg-[#0b0b1c]/50 p-4">
              <div className="mb-2 flex items-center gap-2">
                <Icon name="Cpu" size={12} className="animate-pulse text-[#ffb627]" />
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#ffb627]/70">
                  Varredura neural…
                </span>
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-3/4 animate-pulse rounded bg-[#ffb627]/20" />
                <div className="h-2 w-1/2 animate-pulse rounded bg-[#ffb627]/15" />
                <div className="h-2 w-2/3 animate-pulse rounded bg-[#ffb627]/10" />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {result && !analyze.isPending && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 12 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-lg border border-[#ffb627]/30 bg-gradient-to-br from-[#ffb627]/8 to-[#ff3b5c]/5 p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[#ffb627]">
                  <Icon name="Radar" size={12} />
                  <span className="text-[9px] font-semibold uppercase tracking-[0.25em]">
                    Varredura neural
                  </span>
                </div>
                {itemsFound !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-mono font-bold ${
                      itemsFound === 0
                        ? "bg-[#2bff88]/15 text-[#2bff88]"
                        : "bg-[#ff3b5c]/15 text-[#ff3b5c]"
                    }`}
                  >
                    {itemsFound === 0
                      ? "TUDO EM DIA"
                      : `${itemsFound} alvo(s)`}
                  </span>
                )}
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {result}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ===== ASSISTENTE TAB =====
interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

function AssistantPanel() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updated.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro no assistente", {
          description: data.error ?? "Erro desconhecido.",
        });
        return;
      }
      const assistantMsg: ChatMessage = {
        role: "assistant",
        content: data.reply ?? "Sem resposta.",
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      toast.error("Erro de rede", {
        description: (err as Error).message,
      });
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages]);

  const suggestions = useMemo(
    () => SUGGESTIONS.sort(() => Math.random() - 0.5).slice(0, 3),
    [] // only compute once on mount
  );

  return (
    <div className="flex flex-col">
      <div className="mb-3 flex items-center gap-1.5 text-[#b14dff]">
        <Icon name="Bot" size={14} />
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
          Assistente Neural
        </span>
        <span className="ml-auto text-[9px] text-muted-foreground">
          Pergunte sobre seus dados
        </span>
      </div>

      {/* Chat messages area */}
      <div
        ref={scrollRef}
        className="max-h-64 overflow-y-auto rounded-lg border border-[#b14dff]/20 bg-[#0b0b1c]/50 p-3"
        style={{
          scrollbarWidth: "thin",
          scrollbarColor: "#b14dff33 transparent",
        }}
      >
        {messages.length === 0 && (
          <div className="py-4 text-center">
            <Icon
              name="Bot"
              size={24}
              className="mx-auto mb-2 text-[#b14dff]/40"
            />
            <p className="text-[10px] text-muted-foreground">
              Converse com a IA sobre sua vida.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => setInput(s)}
                  className="rounded-full border border-[#b14dff]/30 bg-[#b14dff]/8 px-2.5 py-1 text-[9px] text-[#b14dff]/80 transition-all hover:bg-[#b14dff]/15 hover:text-[#b14dff]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {messages.map((msg, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-lg border px-3 py-2 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "border-[#b14dff]/40 bg-[#b14dff]/12 text-foreground"
                    : "border-[#22e5ff]/30 bg-gradient-to-br from-[#22e5ff]/8 to-[#b14dff]/5 text-foreground"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="mb-1 flex items-center gap-1 text-[#22e5ff]">
                    <Icon name="Cpu" size={10} />
                    <span className="text-[8px] font-semibold uppercase tracking-[0.2em]">
                      Neural
                    </span>
                  </div>
                )}
                <div className="whitespace-pre-wrap text-xs">{msg.content}</div>
              </div>
            </motion.div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-lg border border-[#22e5ff]/20 bg-[#22e5ff]/5 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Icon name="Cpu" size={10} className="animate-pulse text-[#22e5ff]" />
                  <span className="text-[9px] font-mono uppercase tracking-[0.2em] text-[#22e5ff]/70">
                    Pensando…
                  </span>
                </div>
                <div className="mt-1.5 space-y-1">
                  <div className="h-1.5 w-3/4 animate-pulse rounded bg-[#22e5ff]/20" />
                  <div className="h-1.5 w-1/2 animate-pulse rounded bg-[#22e5ff]/15" />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Input area */}
      <div className="mt-3 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Pergunte algo..."
          disabled={loading}
          className="flex-1 rounded-lg border border-[#b14dff]/30 bg-[#0b0b1c]/70 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-[#b14dff]/70 focus:outline-none focus:ring-2 focus:ring-[#b14dff]/20 disabled:opacity-50 transition-all"
        />
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          className="btn-cyber shrink-0 flex items-center gap-1.5 rounded-lg border border-[#b14dff]/60 bg-[#b14dff]/15 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.15em] text-[#b14dff] transition-all hover:bg-[#b14dff]/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? (
            <Icon name="Loader2" size={12} className="animate-spin" />
          ) : (
            <Icon name="Send" size={12} />
          )}
          Enviar
        </button>
      </div>
    </div>
  );
}

// ===== Shared sub-components =====

function TypingText({ text }: { text: string }) {
  const tokens = useMemo(() => text.split(/(\s+)/), [text]);
  const [visibleCount, setVisibleCount] = useState(0);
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
      className="hidden items-center gap-1 rounded-full border border-[#22e5ff]/30 bg-[#22e5ff]/8 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#22e5ff] sm:inline-flex"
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

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (typeof v === "number") return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    return v.length > 24 ? v.slice(0, 23) + "…" : v;
  }
  return String(v).slice(0, 24);
}
