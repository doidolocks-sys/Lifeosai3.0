"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/cyber/icon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import type { ModuleId } from "@/lib/modules";
import { ACCENT_HEX } from "@/lib/modules";
import { useLog } from "@/hooks/use-log";

interface AiBulkInsertProps {
  module: ModuleId;
  accentHex?: string;
  endpoint: string;
  invalidateKeys: unknown[][];
  triggerLabel?: string;
  promptHint?: string;
}

interface BulkResult {
  created: Array<{ id: string; title: string }>;
  count: number;
  message?: string;
  error?: string;
}

export function AiBulkInsert({
  module,
  accentHex,
  endpoint,
  invalidateKeys,
  triggerLabel = "Inserção em massa via IA",
  promptHint,
}: AiBulkInsertProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [portalTarget, setPortalTarget] = useState<HTMLDivElement | null>(null);
  const qc = useQueryClient();
  const { log } = useLog();

  const hex = accentHex ?? ACCENT_HEX.cyan;

  // Create a dedicated portal container on mount to avoid hydration issues
  useEffect(() => {
    const el = document.createElement("div");
    el.setAttribute("data-ai-bulk-portal", "");
    document.body.appendChild(el);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPortalTarget(el);
    return () => { document.body.removeChild(el); };
  }, []);

  // Lock body scroll when open
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [open]);

  const run = useMutation({
    mutationFn: async () => {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, hint: promptHint }),
      });
      const data = (await res.json()) as BulkResult;
      if (!res.ok) throw new Error(data.error ?? "Falha na inserção via IA");
      return data;
    },
    onSuccess: async (data) => {
      invalidateKeys.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      qc.invalidateQueries({ queryKey: ["logs"] });
      await log({
        module,
        action: "AI_BULK_INSERT",
        title: `Inserção em massa via IA: ${data.count} item(ns)`,
        description: `Módulo ${module}. IA extraiu ${data.count} entidade(s) do texto colado.`,
        meta: { count: data.count, module },
      });
      toast.success(data.message ?? `${data.count} item(ns) extraído(s) pela IA.`);
      setOpen(false);
      setText("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const modalContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="ai-bulk-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={() => { if (!run.isPending) setOpen(false); }}
          className="fixed inset-0 grid place-items-center bg-black/80 p-4 backdrop-blur-md"
          style={{ zIndex: 99999 }}
        >
          <motion.div
            key="ai-bulk-card"
            initial={{ scale: 0.92, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: 14 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-xl border bg-gradient-to-b from-[#16162e]/98 to-[#0e0e20]/98 backdrop-blur-xl"
            style={{ borderColor: `${hex}44` }}
          >
            {/* corner ticks */}
            <span className="pointer-events-none absolute left-0 top-0 h-3 w-3 rounded-tl-xl border-l border-t" style={{ borderColor: `${hex}88` }} />
            <span className="pointer-events-none absolute right-0 top-0 h-3 w-3 rounded-tr-xl border-r border-t" style={{ borderColor: `${hex}88` }} />
            <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 rounded-bl-xl border-l border-b" style={{ borderColor: `${hex}88` }} />
            <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 rounded-br-xl border-r border-b" style={{ borderColor: `${hex}88` }} />

            <div className="p-5">
              {/* header */}
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className="grid h-10 w-10 place-items-center rounded-lg border"
                    style={{ borderColor: `${hex}66`, background: `${hex}18`, color: hex }}
                  >
                    <Icon name="Sparkles" size={20} className="animate-pulse-glow" />
                  </div>
                  <div>
                    <h3
                      className="font-display text-base font-bold uppercase tracking-[0.18em]"
                      style={{ color: hex }}
                    >
                      Inserção em Massa IA
                    </h3>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      Módulo {module} · cole um bloco de texto
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Icon name="X" size={18} />
                </button>
              </div>

              {/* body */}
              <div className="space-y-3">
                <div className="rounded-lg border border-[#22e5ff]/20 bg-[#22e5ff]/5 p-3 text-xs text-muted-foreground">
                  <div className="mb-1 flex items-center gap-1.5 text-[#22e5ff]">
                    <Icon name="Cpu" size={12} />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
                      Como funciona
                    </span>
                  </div>
                  Cole qualquer texto (anotações, lista mental, recado, brainstorm).
                  A IA fará <strong className="text-foreground">parsing automático</strong>{" "}
                  extraindo entidades (datas, categorias, razões) e distribuirá nos
                  campos corretos do sistema.
                </div>

                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Ex:\nleitura para entretenimento  entretenimento  10/10/2025\nestudar musica  estudo  10/10/2025\ncorrer na rua  treino  10/10/2025`}
                  rows={7}
                  className="resize-none border-[#22e5ff]/30 bg-card/60 font-mono text-sm focus-visible:border-[#22e5ff]/60"
                />
                <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>{text.length}/8000 caracteres</span>
                  <span className="flex items-center gap-1">
                    <Icon name="Zap" size={10} className="text-[#2bff88]" />
                    Powered by neural core
                  </span>
                </div>
              </div>

              {/* footer */}
              <div className="mt-5 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  className="text-muted-foreground"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => run.mutate()}
                  disabled={run.isPending || !text.trim()}
                  className="border"
                  style={{ borderColor: `${hex}66`, background: `${hex}22`, color: hex }}
                >
                  <Icon
                    name={run.isPending ? "Loader2" : "Wand2"}
                    size={14}
                    className={`mr-1.5 ${run.isPending ? "animate-spin" : ""}`}
                  />
                  {run.isPending ? "Analisando..." : "Extrair e inserir"}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="border bg-card/40 text-foreground hover:bg-card/60"
        style={{ borderColor: `${hex}55` }}
      >
        <Icon name="Sparkles" size={14} className="mr-1.5" style={{ color: hex }} />
        {triggerLabel}
      </Button>

      {portalTarget && createPortal(modalContent, portalTarget)}
    </>
  );
}
