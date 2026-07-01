"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useUIStore } from "@/store/ui";
import { Icon } from "@/components/cyber/icon";
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";
import { playSound } from "@/lib/sounds";
import { toast } from "sonner";

// ===== Types =====

interface AssistantAction {
  tool: string;
  args: Record<string, unknown>;
  label: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  /** assistant messages may include proposed actions */
  actions?: AssistantAction[];
  /** per-action execution state (keyed by action index within the message) */
  actionStates?: Record<number, ActionState>;
}

type ActionState =
  | { status: "pending" }
  | { status: "executing" }
  | { status: "done"; result?: string; at: number }
  | { status: "error"; error: string; at: number }
  | { status: "dismissed"; at: number };

interface AssistantResponse {
  reply: string;
  actions: AssistantAction[];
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

const SUGGESTIONS = [
  "Quantas tarefas concluí essa semana?",
  "Que contas vencem nos próximos 7 dias?",
  "Como está meu humor recentemente?",
  "O que está atrasado no sistema?",
  "Quais atividades do Nicolas estão pendentes?",
  "Resumo do meu dia",
];

const ACTION_SUGGESTIONS = [
  "Adicione rotina: Beber 2L de água",
  "Paguei a conta de luz",
  "Estou ansioso hoje 6/10",
  "Preciso renovar CPF até sexta",
];

/**
 * AssistantChatModal — global AI chat overlay.
 *
 * Opened via Ctrl/Cmd+L. Conversational interface where the user can ask
 * questions about their life data AND request actions. The assistant:
 *   1. Answers questions in natural language (READ-ONLY queries)
 *   2. Proposes structured actions for the user to confirm (function calling)
 *
 * Actions are rendered as cards below the assistant reply. The user clicks
 * "Confirmar" to execute (frontend dispatches to the appropriate API endpoint)
 * or "Descartar" to dismiss.
 *
 * Multi-turn: maintains conversation history (last 12 messages sent to LLM).
 */
export function AssistantChatModal() {
  const open = useUIStore((s) => s.assistantOpen);
  const setOpen = useUIStore((s) => s.setAssistantOpen);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("lifeos-assistant-chat");
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed.slice(-100) : [];
      }
    } catch {
      // ignore parse errors
    }
    return [];
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState<AssistantResponse["context"] | null>(
    null
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounced localStorage persistence
  useEffect(() => {
    if (messages.length === 0) return;
    const timer = setTimeout(() => {
      localStorage.setItem(
        "lifeos-assistant-chat",
        JSON.stringify(messages.slice(-100))
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [messages]);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const userMsg: ChatMessage = {
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data: AssistantResponse = await res.json();
      if (!res.ok) {
        setError((data as unknown as { error?: string }).error ?? "Falha na resposta.");
        playSound.error();
        return;
      }
      const assistantMsg: ChatMessage = {
        role: "assistant",
        content: data.reply,
        timestamp: Date.now(),
        actions: data.actions ?? [],
        actionStates:
          (data.actions ?? []).length > 0
            ? Object.fromEntries(
                data.actions.map((_, i) => [i, { status: "pending" } as ActionState])
              )
            : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setContext(data.context);
      playSound.success();
    } catch (err) {
      setError((err as Error).message ?? "Erro de rede.");
      playSound.error();
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    send(input);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  }

  const clearConversation = useCallback(() => {
    setMessages([]);
    setContext(null);
    setError(null);
    localStorage.removeItem("lifeos-assistant-chat");
    playSound.capture();
    toast.info("Conversa reiniciada.");
  }, []);

  /** Updates the state of one action within one assistant message. */
  function setActionState(
    msgIdx: number,
    actionIdx: number,
    state: ActionState
  ) {
    setMessages((prev) => {
      const next = [...prev];
      const msg = next[msgIdx];
      if (!msg) return prev;
      next[msgIdx] = {
        ...msg,
        actionStates: {
          ...(msg.actionStates ?? {}),
          [actionIdx]: state,
        },
      };
      return next;
    });
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 px-3 pb-3 backdrop-blur-sm sm:items-center sm:p-4 sm:pb-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.97 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#b14dff]/40 bg-gradient-to-b from-[#0e0e20]/95 to-[#070716]/98 shadow-[0_0_48px_rgba(177,77,255,0.18)]"
          >
            <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#b14dff]/12 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-[#22e5ff]/8 blur-3xl" />

            {/* ===== HEADER ===== */}
            <div className="relative flex items-center justify-between border-b border-[#b14dff]/15 bg-[#b14dff]/5 px-5 py-3">
              <div className="flex items-center gap-3">
                <div className="relative grid h-9 w-9 place-items-center rounded-lg border border-[#b14dff]/50 bg-[#b14dff]/10 text-[#b14dff]">
                  <Icon name="Bot" size={18} className="animate-pulse-glow" />
                  <span className="pointer-events-none absolute -left-px -top-px h-1.5 w-1.5 border-l border-t border-[#b14dff]" />
                  <span className="pointer-events-none absolute -bottom-px -right-px h-1.5 w-1.5 border-b border-r border-[#b14dff]" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-[#b14dff]">
                    Assistente Neural
                  </h3>
                  <p className="text-[10px] text-muted-foreground">
                    Consulta + executa ações · a IA propõe, você confirma
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {messages.length > 0 && (
                  <CyberTooltip label="Limpar histórico de conversa" accent="red">
                    <button
                      onClick={clearConversation}
                      aria-label="Limpar conversa"
                      className="grid h-8 w-8 place-items-center rounded-lg border border-[#ff3b5c]/30 bg-[#ff3b5c]/5 text-[#ff3b5c]/80 transition-colors hover:bg-[#ff3b5c]/15 hover:text-[#ff3b5c]"
                    >
                      <Icon name="Trash2" size={13} />
                    </button>
                  </CyberTooltip>
                )}
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Fechar assistente"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-[#ff3b5c]/30 bg-[#ff3b5c]/5 text-[#ff3b5c]/80 transition-colors hover:bg-[#ff3b5c]/15 hover:text-[#ff3b5c]"
                >
                  <Icon name="X" size={14} />
                </button>
              </div>
            </div>

            {/* ===== CONTEXT STRIP ===== */}
            {context && (
              <div className="relative flex flex-wrap items-center gap-2 border-b border-[#b14dff]/10 bg-[#0b0b1c]/40 px-4 py-2 text-[10px]">
                <ContextChip
                  label="Rotina"
                  value={`${context.routineDone}✓ / ${context.routinePending}⏳`}
                  color="#2bff88"
                />
                {context.prazoOverdue > 0 && (
                  <ContextChip
                    label="Atrasadas"
                    value={String(context.prazoOverdue)}
                    color="#ff3b5c"
                  />
                )}
                {context.billsPending > 0 && (
                  <ContextChip
                    label="Contas"
                    value={`R$ ${context.totalPendingBills.toFixed(0)}`}
                    color="#ffb627"
                  />
                )}
                <ContextChip
                  label="Humor"
                  value={`${context.moodCount} (${context.moodAvgIntensity}/10)`}
                  color="#ff2d95"
                />
                {context.childAgeMonths !== null && (
                  <ContextChip
                    label="Nicolas"
                    value={`${context.childAgeMonths}m`}
                    color="#ffb627"
                  />
                )}
              </div>
            )}

            {/* ===== MESSAGES ===== */}
            <div
              ref={scrollRef}
              className="relative flex-1 overflow-y-auto px-4 py-4"
            >
              {messages.length === 0 && !loading && (
                <EmptyState onPick={send} />
              )}

              {messages.map((m, i) => (
                <MessageBubble
                  key={i}
                  message={m}
                  msgIdx={i}
                  onActionState={setActionState}
                />
              ))}

              {loading && (
                <div className="flex items-start gap-3">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[#b14dff]/50 bg-[#b14dff]/10 text-[#b14dff]">
                    <Icon name="Bot" size={12} />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-[#b14dff]/30 bg-[#b14dff]/5 px-3 py-2">
                    <div className="flex items-center gap-1">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#b14dff]"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 px-3 py-2 text-xs text-[#ff3b5c]">
                  <Icon name="AlertTriangle" size={12} className="mt-px shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* ===== INPUT ===== */}
            <div className="relative border-t border-[#b14dff]/15 bg-[#0b0b1c]/60 p-3">
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Icon
                    name="MessageSquareText"
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b14dff]/60"
                  />
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={loading}
                    maxLength={500}
                    placeholder="Pergunte ou peça uma ação… ex: 'Adicione rotina: beber água'"
                    className="w-full rounded-lg border border-[#b14dff]/30 bg-[#0b0b1c]/70 py-2 pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-[#b14dff]/70 focus:outline-none focus:ring-2 focus:ring-[#b14dff]/20 disabled:opacity-50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="btn-cyber grid h-9 w-9 place-items-center rounded-lg border border-[#b14dff]/60 bg-[#b14dff]/15 text-[#b14dff] transition-all hover:bg-[#b14dff]/25 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Enviar"
                >
                  <Icon
                    name={loading ? "Loader2" : "Send"}
                    size={14}
                    className={loading ? "animate-spin" : ""}
                  />
                </button>
              </form>
              <div className="mt-1.5 flex items-center justify-between text-[9px] text-muted-foreground/60">
                <span className="flex items-center gap-1">
                  <Icon name="CornerDownLeft" size={9} className="text-[#b14dff]/60" />
                  Enter envia · Shift+Enter quebra
                </span>
                <span className="font-mono">
                  <kbd className="text-[#b14dff]/70">Ctrl+L</kbd> · {input.length}/500
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function EmptyState({ onPick }: { onPick: (s: string) => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex h-full flex-col items-center justify-center px-4 text-center"
    >
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-full border border-[#b14dff]/40 bg-[#b14dff]/10 text-[#b14dff]">
        <Icon name="Sparkles" size={24} className="animate-pulse-glow" />
      </div>
      <h4 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-[#b14dff]">
        Olá, eu sou seu Assistente Neural
      </h4>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">
        Posso consultar seus módulos e responder perguntas, ou propor ações
        (criar tarefas, marcar como feito, pagar contas, registrar humor) que
        você confirma com um clique.
      </p>
      <div className="mt-5 w-full max-w-md">
        <div className="mb-2 text-[9px] font-semibold uppercase tracking-[0.25em] text-[#b14dff]/70">
          Ações rápidas
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ACTION_SUGGESTIONS.map((s, i) => (
            <motion.button
              key={`a-${i}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i + 0.1 }}
              onClick={() => onPick(s)}
              className="group flex items-center gap-2 rounded-lg border border-[#2bff88]/25 bg-[#0b0b1c]/40 px-3 py-2 text-left text-[11px] text-muted-foreground transition-all hover:border-[#2bff88]/60 hover:bg-[#2bff88]/8 hover:text-[#2bff88]"
            >
              <Icon
                name="Zap"
                size={11}
                className="shrink-0 text-[#2bff88]/60 transition-transform group-hover:scale-110"
              />
              <span className="line-clamp-1">{s}</span>
            </motion.button>
          ))}
        </div>
        <div className="mb-2 mt-4 text-[9px] font-semibold uppercase tracking-[0.25em] text-[#b14dff]/70">
          Perguntas
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SUGGESTIONS.map((s, i) => (
            <motion.button
              key={`q-${i}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i + 0.15 }}
              onClick={() => onPick(s)}
              className="group flex items-center gap-2 rounded-lg border border-[#b14dff]/25 bg-[#0b0b1c]/40 px-3 py-2 text-left text-[11px] text-muted-foreground transition-all hover:border-[#b14dff]/60 hover:bg-[#b14dff]/8 hover:text-[#b14dff]"
            >
              <Icon
                name="ArrowUpRight"
                size={11}
                className="shrink-0 text-[#b14dff]/60 transition-transform group-hover:translate-x-0.5"
              />
              <span className="line-clamp-1">{s}</span>
            </motion.button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function MessageBubble({
  message,
  msgIdx,
  onActionState,
}: {
  message: ChatMessage;
  msgIdx: number;
  onActionState: (msgIdx: number, actionIdx: number, state: ActionState) => void;
}) {
  const isUser = message.role === "user";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`mb-3 flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}
    >
      <div
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border ${
          isUser
            ? "border-[#22e5ff]/50 bg-[#22e5ff]/10 text-[#22e5ff]"
            : "border-[#b14dff]/50 bg-[#b14dff]/10 text-[#b14dff]"
        }`}
      >
        <Icon name={isUser ? "User" : "Bot"} size={12} />
      </div>
      <div className={`max-w-[78%] ${isUser ? "" : "w-full max-w-[85%]"}`}>
        <div
          className={`rounded-2xl px-3 py-2 text-sm ${
            isUser
              ? "rounded-tr-sm border border-[#22e5ff]/30 bg-[#22e5ff]/8 text-foreground"
              : "rounded-tl-sm border border-[#b14dff]/30 bg-[#b14dff]/5 text-foreground"
          }`}
        >
          <div className="whitespace-pre-wrap leading-relaxed">{message.content}</div>
          <div className="mt-1 text-right font-mono text-[8px] text-muted-foreground/60">
            {new Date(message.timestamp).toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        </div>
        {/* Action cards (only on assistant messages) */}
        {message.actions && message.actions.length > 0 && (
          <div className="mt-2 space-y-2">
            {message.actions.map((action, ai) => (
              <ActionCard
                key={ai}
                action={action}
                state={message.actionStates?.[ai] ?? { status: "pending" }}
                onStateChange={(state) => onActionState(msgIdx, ai, state)}
              />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

const TOOL_META: Record<
  string,
  { icon: string; color: string; verb: string }
> = {
  create_routine: { icon: "Repeat", color: "#22e5ff", verb: "Criar rotina" },
  create_prazo: { icon: "CalendarClock", color: "#ffb627", verb: "Criar tarefa com prazo" },
  create_flex: { icon: "Waves", color: "#ff2d95", verb: "Criar tarefa flexível" },
  mark_routine_done: { icon: "CheckCircle2", color: "#2bff88", verb: "Concluir rotina" },
  pay_bill: { icon: "BadgeDollarSign", color: "#ff3b5c", verb: "Pagar conta" },
  log_mood: { icon: "HeartPulse", color: "#b14dff", verb: "Registrar humor" },
  create_budget_block: { icon: "PiggyBank", color: "#ffb627", verb: "Criar bloco orçamentário" },
  create_fatherhood_activity: { icon: "Baby", color: "#2bff88", verb: "Criar atividade de paternidade" },
  delete_routine: { icon: "Trash2", color: "#ff3b5c", verb: "Excluir rotina" },
  edit_prazo_date: { icon: "CalendarClock", color: "#ffb627", verb: "Alterar prazo" },
};

function ActionCard({
  action,
  state,
  onStateChange,
}: {
  action: AssistantAction;
  state: ActionState;
  onStateChange: (s: ActionState) => void;
}) {
  const qc = useQueryClient();
  const meta = TOOL_META[action.tool] ?? {
    icon: "Cog",
    color: "#b14dff",
    verb: action.tool,
  };

  async function execute() {
    onStateChange({ status: "executing" });
    try {
      const result = await dispatchAction(action);
      onStateChange({ status: "done", result, at: Date.now() });
      playSound.success();
      // Invalidate the relevant query keys
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["humor"] });
      qc.invalidateQueries({ queryKey: ["paternidade"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      qc.invalidateQueries({ queryKey: ["streaks"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["today"] });
      toast.success("Ação executada com sucesso.");
    } catch (e) {
      const err = (e as Error).message ?? "Falha na execução";
      onStateChange({ status: "error", error: err, at: Date.now() });
      playSound.error();
      toast.error(err);
    }
  }

  function dismiss() {
    onStateChange({ status: "dismissed", at: Date.now() });
  }

  // Args preview — show key fields depending on tool
  const argsPreview = formatArgsPreview(action);

  if (state.status === "dismissed") {
    return null;
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="rounded-xl border bg-[#0b0b1c]/70 p-3"
      style={{
        borderColor: `${meta.color}55`,
        boxShadow: `inset 0 1px 0 ${meta.color}18, 0 0 12px ${meta.color}10`,
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
          style={{
            borderColor: `${meta.color}88`,
            background: `${meta.color}14`,
            color: meta.color,
          }}
        >
          <Icon name={meta.icon} size={14} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="text-[9px] font-bold uppercase tracking-[0.2em]"
              style={{ color: meta.color }}
            >
              {meta.verb}
            </span>
            <span className="text-[8px] uppercase tracking-wider text-muted-foreground/60">
              proposta pela IA
            </span>
          </div>
          <div className="mt-0.5 text-sm font-medium text-foreground">
            {action.label}
          </div>
          {argsPreview && (
            <div className="mt-1 font-mono text-[10px] text-muted-foreground/80">
              {argsPreview}
            </div>
          )}

          {/* Action state */}
          {state.status === "executing" && (
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <Icon
                name="Loader2"
                size={11}
                className="animate-spin text-[#b14dff]"
              />
              Executando…
            </div>
          )}
          {state.status === "done" && (
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[#2bff88]">
              <Icon name="CheckCircle2" size={11} />
              Feito ·{" "}
              {new Date(state.at).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </div>
          )}
          {state.status === "error" && (
            <div className="mt-2 flex items-start gap-1.5 text-[10px] text-[#ff3b5c]">
              <Icon name="AlertTriangle" size={11} className="mt-px shrink-0" />
              <span className="line-clamp-2">{state.error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Action buttons */}
      {(state.status === "pending" || state.status === "error") && (
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={execute}
            disabled={state.status === "executing"}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2bff88]/60 bg-[#2bff88]/15 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#2bff88] transition-all hover:bg-[#2bff88]/25 disabled:opacity-50"
          >
            <Icon name="Check" size={11} />
            Confirmar
          </button>
          <button
            onClick={dismiss}
            className="inline-flex items-center gap-1.5 rounded-md border border-border/40 bg-card/30 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-all hover:bg-card/50 hover:text-foreground"
          >
            <Icon name="X" size={11} />
            Descartar
          </button>
        </div>
      )}
    </motion.div>
  );
}

function formatArgsPreview(action: AssistantAction): string {
  const a = action.args;
  switch (action.tool) {
    case "create_routine":
      return `title: "${a.title}"`;
    case "create_prazo":
      return `title: "${a.title}" · dueDate: ${a.dueDate ?? "auto (+2d)"}`;
    case "create_flex":
      return `title: "${a.title}"${a.category ? ` · categoria: ${a.category}` : ""}`;
    case "mark_routine_done":
      return `match: "${a.title}"`;
    case "pay_bill":
      return `match: "${a.title}"`;
    case "log_mood":
      return `${a.classification} · ${a.intensity ?? 5}/10${
        a.trigger ? ` · gatilho: "${a.trigger}"` : ""
      }`;
    case "create_budget_block":
      return `label: "${a.label}" · limite: R$ ${a.limit ?? 0}`;
    case "create_fatherhood_activity":
      return `title: "${a.title}"${a.category ? ` · categoria: ${a.category}` : ""}${a.description ? ` · desc: "${a.description}"` : ""}`;
    case "delete_routine":
      return `match: "${a.title}"`;
    case "edit_prazo_date":
      return `match: "${a.title}" · nova data: ${a.dueDate ?? "?"}`;
    default:
      return JSON.stringify(a);
  }
}

/**
 * Dispatches a proposed action to the appropriate API endpoint.
 * Returns a short result description on success.
 */
async function dispatchAction(action: AssistantAction): Promise<string> {
  const a = action.args;
  switch (action.tool) {
    case "create_routine": {
      const res = await fetch("/api/rotina", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: String(a.title) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao criar rotina");
      return `Rotina criada (id: ${data.task?.id?.slice(-6) ?? "?"})`;
    }
    case "create_prazo": {
      const res = await fetch("/api/prazo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(a.title),
          dueDate: a.dueDate ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao criar tarefa");
      return `Tarefa criada (vence ${new Date(data.task?.dueDate).toLocaleDateString("pt-BR")})`;
    }
    case "create_flex": {
      const res = await fetch("/api/flexivel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(a.title),
          category:
            typeof a.category === "string" ? a.category : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao criar tarefa");
      return `Tarefa flexível criada`;
    }
    case "mark_routine_done": {
      // Find the routine task by title (case-insensitive contains)
      const list = await fetch("/api/rotina").then((r) => r.json());
      const match = (list.tasks ?? []).find(
        (t: { title: string; status: string }) =>
          t.status === "PENDENTE" &&
          t.title.toLowerCase().includes(String(a.title).toLowerCase())
      );
      if (!match) {
        throw new Error(
          `Nenhuma rotina pendente corresponde a "${a.title}"`
        );
      }
      const res = await fetch(`/api/rotina/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CONCLUIDA" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao concluir rotina");
      return `Rotina "${match.title}" concluída`;
    }
    case "pay_bill": {
      // Find the bill by label (case-insensitive contains)
      const list = await fetch("/api/gastos").then((r) => r.json());
      const match = (list.bills ?? []).find(
        (b: { label: string; status: string }) =>
          b.status === "PENDENTE" &&
          b.label.toLowerCase().includes(String(a.title).toLowerCase())
      );
      if (!match) {
        throw new Error(
          `Nenhuma conta pendente corresponde a "${a.title}"`
        );
      }
      const res = await fetch(`/api/gastos/bill/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao pagar conta");
      return `Conta "${match.label}" marcada como paga`;
    }
    case "log_mood": {
      const res = await fetch("/api/humor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classification: a.classification,
          intensity: a.intensity ?? 5,
          trigger: a.trigger ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Falha ao registrar humor");
      return `Humor ${a.classification} ${a.intensity ?? 5}/10 registrado`;
    }
    case "create_budget_block": {
      const res = await fetch("/api/gastos/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: String(a.label),
          amount: Number(a.limit),
        }),
      });
      const bdata = await res.json();
      if (!res.ok) throw new Error(bdata.error ?? "Falha ao criar bloco orçamentário");
      return `Bloco orçamentário "${a.label}" criado (R$ ${a.limit})`;
    }
    case "create_fatherhood_activity": {
      const res = await fetch("/api/paternidade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: String(a.title),
          description: a.description ? String(a.description) : undefined,
          category: a.category ? String(a.category) : undefined,
        }),
      });
      const fdata = await res.json();
      if (!res.ok) throw new Error(fdata.error ?? "Falha ao criar atividade");
      return `Atividade de paternidade "${a.title}" criada`;
    }
    case "delete_routine": {
      // Find the routine task by title (case-insensitive contains)
      const list = await fetch("/api/rotina").then((r) => r.json());
      const match = (list.tasks ?? []).find(
        (t: { title: string }) =>
          t.title.toLowerCase().includes(String(a.title).toLowerCase())
      );
      if (!match) {
        throw new Error(
          `Nenhuma rotina corresponde a "${a.title}"`
        );
      }
      const res = await fetch(`/api/rotina/${match.id}`, {
        method: "DELETE",
      });
      const ddata = await res.json();
      if (!res.ok) throw new Error(ddata.error ?? "Falha ao excluir rotina");
      return `Rotina "${match.title}" excluída`;
    }
    case "edit_prazo_date": {
      // Find the prazo task by title (case-insensitive contains)
      const list = await fetch("/api/prazo").then((r) => r.json());
      const match = (list.tasks ?? []).find(
        (t: { title: string; status: string }) =>
          t.status === "PENDENTE" &&
          t.title.toLowerCase().includes(String(a.title).toLowerCase())
      );
      if (!match) {
        throw new Error(
          `Nenhuma tarefa com prazo corresponde a "${a.title}"`
        );
      }
      const res = await fetch(`/api/prazo/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueDate: String(a.dueDate) }),
      });
      const pdata = await res.json();
      if (!res.ok) throw new Error(pdata.error ?? "Falha ao alterar prazo");
      return `Prazo de "${match.title}" alterado para ${new Date(String(a.dueDate)).toLocaleDateString("pt-BR")}`;
    }
    default:
      throw new Error(`Ferramenta desconhecida: ${action.tool}`);
  }
}

function ContextChip({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <span
      className="flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono"
      style={{
        borderColor: `${color}33`,
        background: `${color}10`,
        color,
      }}
    >
      <span className="text-[8px] uppercase opacity-70">{label}</span>
      <span className="font-bold">{value}</span>
    </span>
  );
}
