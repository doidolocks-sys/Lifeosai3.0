"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface ForgetResponse {
  result: string;
  itemsFound: number;
  context: string;
}

/**
 * "Estou esquecendo?" — AI scans all modules for stale/overdue/forgotten items.
 * Renders a hint input + analyze button + neural result panel.
 */
export function ForgetScanner() {
  const [hint, setHint] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [itemsFound, setItemsFound] = useState<number | null>(null);
  const qc = useQueryClient();
  const { toast } = useToast();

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
      toast({
        title: "Análise neural concluída",
        description:
          data.itemsFound === 0
            ? "Nada esquecido detectado."
            : `${data.itemsFound} categoria(s) com itens esquecidos.`,
      });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (e: Error) => {
      toast({
        title: "Erro na análise",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  return (
    <NeonCard accent="amber" className="relative overflow-hidden p-5">
      <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#ffb627]/10 blur-3xl" />
      <NeonHeader
        title="Estou esquecendo?"
        accent="amber"
        subtitle="A IA cruza TODOS os módulos procurando itens esquecidos, atrasados ou parados"
        icon={
          <Icon
            name="Search"
            size={20}
            className={analyze.isPending ? "animate-spin" : ""}
          />
        }
      />
      <div className="relative mt-4 flex flex-col gap-2 sm:flex-row">
        <Input
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          placeholder="Foco opcional (ex: tarefas da casa, contas da semana...)"
          className="border-[#ffb627]/30 bg-[#ffb627]/5 text-foreground placeholder:text-muted-foreground/60"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !analyze.isPending) analyze.mutate();
          }}
        />
        <Button
          onClick={() => analyze.mutate()}
          disabled={analyze.isPending}
          className="shrink-0 border border-[#ffb627]/50 bg-[#ffb627]/15 text-[#ffb627] hover:bg-[#ffb627]/25 hover:text-[#ffb627]"
        >
          <Icon
            name={analyze.isPending ? "Loader2" : "Radar"}
            size={14}
            className={`mr-1.5 ${analyze.isPending ? "animate-spin" : ""}`}
          />
          {analyze.isPending ? "Escaneando..." : "O que esqueci?"}
        </Button>
      </div>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 16 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="relative overflow-hidden"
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
    </NeonCard>
  );
}
