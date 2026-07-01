"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useLog } from "@/hooks/use-log";

interface ImportResult {
  created: {
    rotina: number;
    prazo: number;
    flexivel: number;
    bills: number;
    total: number;
  };
  preview: Array<{
    module: string;
    title: string;
    fields: Record<string, unknown>;
  }>;
  summary: string;
}

const MODULE_HEX: Record<string, string> = {
  ROTINA: "#2bff88",
  PRAZO: "#ffb627",
  FLEXIVEL: "#b14dff",
  BILL: "#ff3b5c",
};

/**
 * AI Import panel — paste text/JSON, AI parses and distributes to the right
 * modules. Renders as a modal overlay triggered by a button.
 */
export function AiImportPanel() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const qc = useQueryClient();
  const { log } = useLog();

  const run = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as ImportResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha na importação via IA");
      return data;
    },
    onSuccess: async (data) => {
      setResult(data);
      // invalidate all module queries so the new entities show up
      qc.invalidateQueries({ queryKey: ["logs"] });
      qc.invalidateQueries({ queryKey: ["today"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["routine-tasks"] });
      qc.invalidateQueries({ queryKey: ["deadline-tasks"] });
      qc.invalidateQueries({ queryKey: ["flex-tasks"] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      await log({
        module: "DASHBOARD",
        action: "AI_IMPORT",
        title: data.summary,
        description: `Importação via IA: ${data.created.total} entidade(s)`,
        meta: data.created,
      });
      toast.success(data.summary);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const close = () => {
    setOpen(false);
    setResult(null);
    setText("");
  };

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="btn-cyber border border-[#2bff88]/50 bg-[#2bff88]/15 text-[#2bff88] hover:bg-[#2bff88]/25 hover:text-[#2bff88]"
      >
        <Icon name="Upload" size={14} className="mr-1.5" />
        Importar via IA
      </Button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, y: 14 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 14 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl"
            >
              <NeonCard accent="green" className="p-5">
                {/* header */}
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-lg border border-[#2bff88]/40 bg-[#2bff88]/15 text-[#2bff88]">
                      <Icon
                        name="Upload"
                        size={20}
                        className="animate-pulse-glow"
                      />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold uppercase tracking-[0.18em] text-[#2bff88]">
                        Importação Neural
                      </h3>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                        Cole texto · a IA distribui nos módulos
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={close}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Icon name="X" size={18} />
                  </button>
                </div>

                {/* info banner */}
                <div className="mb-3 rounded-lg border border-[#2bff88]/20 bg-[#2bff88]/5 p-3 text-xs text-muted-foreground">
                  <div className="mb-1 flex items-center gap-1.5 text-[#2bff88]">
                    <Icon name="Cpu" size={12} />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
                      Como funciona
                    </span>
                  </div>
                  Cole qualquer texto (anotações, e-mail, lista mental, JSON
                  parcial). A IA identifica <strong className="text-foreground">rotinas</strong>,{" "}
                  <strong className="text-foreground">prazos com data</strong>,{" "}
                  <strong className="text-foreground">lembretes flexíveis</strong>{" "}
                  e <strong className="text-foreground">contas a pagar</strong>,
                  calcula datas relativas (amanhã, sexta, dia 10...) e cria tudo
                  de uma vez.
                </div>

                {/* input */}
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Ex:\nReunião com João amanhã as 14h\nPagar conta de luz R$ 150,50 até sexta (recorrente)\nEstudar inglês 30min todo dia\nTrocar óleo do carro a cada 90 dias\nAluguel R$ 1800 vence dia 10\nLigar para mãe no domingo`}
                  rows={7}
                  disabled={!!result}
                  className="resize-none border-[#2bff88]/30 bg-card/60 font-mono text-sm focus-visible:border-[#2bff88]/60"
                />
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>{text.length}/12000 caracteres</span>
                  <span className="flex items-center gap-1">
                    <Icon name="Zap" size={10} className="text-[#2bff88]" />
                    Neural parser
                  </span>
                </div>

                {/* result */}
                <AnimatePresence>
                  {result && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginTop: 0 }}
                      animate={{ opacity: 1, height: "auto", marginTop: 16 }}
                      exit={{ opacity: 0, height: 0, marginTop: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-lg border border-[#2bff88]/30 bg-gradient-to-br from-[#2bff88]/8 to-transparent p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-[#2bff88]">
                            <Icon name="CheckCircle2" size={14} />
                            <span className="text-[10px] font-semibold uppercase tracking-[0.25em]">
                              Importação concluída
                            </span>
                          </div>
                          <span className="font-mono text-xs text-muted-foreground">
                            {result.created.total} criado(s)
                          </span>
                        </div>

                        {/* module breakdown */}
                        <div className="mb-3 grid grid-cols-4 gap-2">
                          {(["ROTINA", "PRAZO", "FLEXIVEL", "BILL"] as const).map(
                            (mod) => {
                              const count =
                                mod === "ROTINA"
                                  ? result.created.rotina
                                  : mod === "PRAZO"
                                    ? result.created.prazo
                                    : mod === "FLEXIVEL"
                                      ? result.created.flexivel
                                      : result.created.bills;
                              const hex = MODULE_HEX[mod];
                              return (
                                <div
                                  key={mod}
                                  className="rounded border bg-card/40 px-2 py-2 text-center"
                                  style={{
                                    borderColor: `${hex}33`,
                                    boxShadow: count > 0 ? `0 0 8px ${hex}10` : "none",
                                  }}
                                >
                                  <div
                                    className="font-mono text-xl font-bold"
                                    style={{ color: count > 0 ? hex : "var(--muted-foreground)" }}
                                  >
                                    {count}
                                  </div>
                                  <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
                                    {mod}
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>

                        {/* preview list */}
                        {result.preview.length > 0 && (
                          <div className="max-h-48 space-y-1 overflow-y-auto">
                            {result.preview.map((p, i) => {
                              const hex = MODULE_HEX[p.module] ?? "#888";
                              return (
                                <div
                                  key={i}
                                  className="flex items-center gap-2 rounded border border-border/30 bg-background/40 px-2 py-1"
                                >
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[8px] font-bold"
                                    style={{
                                      background: `${hex}22`,
                                      color: hex,
                                    }}
                                  >
                                    {p.module}
                                  </span>
                                  <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">
                                    {p.title}
                                  </span>
                                  <span className="shrink-0 font-mono text-[9px] text-muted-foreground">
                                    {formatFields(p.fields)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* footer */}
                <div className="mt-5 flex justify-end gap-2">
                  {result ? (
                    <Button
                      onClick={close}
                      className="border border-[#2bff88]/50 bg-[#2bff88]/15 text-[#2bff88] hover:bg-[#2bff88]/25 hover:text-[#2bff88]"
                    >
                      <Icon name="Check" size={14} className="mr-1.5" />
                      Concluído
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        onClick={close}
                        className="text-muted-foreground"
                      >
                        Cancelar
                      </Button>
                      <Button
                        onClick={() => run.mutate()}
                        disabled={run.isPending || !text.trim()}
                        className="border border-[#2bff88]/60 bg-[#2bff88]/20 text-[#2bff88] hover:bg-[#2bff88]/30 hover:text-[#2bff88]"
                      >
                        <Icon
                          name={run.isPending ? "Loader2" : "Sparkles"}
                          size={14}
                          className={`mr-1.5 ${run.isPending ? "animate-spin" : ""}`}
                        />
                        {run.isPending ? "Analisando..." : "Importar com IA"}
                      </Button>
                    </>
                  )}
                </div>
              </NeonCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function formatFields(fields: Record<string, unknown>): string {
  const parts: string[] = [];
  if (fields.dueDate) parts.push(String(fields.dueDate));
  if (fields.amount !== null && fields.amount !== undefined)
    parts.push(`R$${Number(fields.amount).toFixed(2)}`);
  if (fields.category)
    parts.push(String(fields.category));
  if (fields.recurring) parts.push("recorrente");
  return parts.join(" · ") || "—";
}
