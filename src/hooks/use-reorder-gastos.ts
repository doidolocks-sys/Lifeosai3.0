"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLog } from "@/hooks/use-log";

export interface ReorderItem {
  id: string;
  order: number;
}

/**
 * useReorderGastos
 *
 * Batch-update the `order` field of Bill entries via POST /api/gastos/reorder.
 *
 * On success: invalidates ["gastos"], ["logs"], and ["streaks"] query caches +
 * toast.success("Ordem atualizada.").
 * On error: toast.error("Falha ao reordenar.").
 *
 * Optionally logs a global REORDER event — but ONLY when there are > 0 items
 * (avoids double-firing / empty log spam).
 */
export function useReorderGastos() {
  const qc = useQueryClient();
  const { log } = useLog();

  return useMutation({
    mutationFn: async (items: ReorderItem[]) => {
      const res = await fetch("/api/gastos/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error ?? "Falha ao reordenar");
      }
      return res.json();
    },
    onSuccess: async (_data, items) => {
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      qc.invalidateQueries({ queryKey: ["streaks"] });
      toast.success("Ordem atualizada.");
      // Skip empty reorders to avoid log noise.
      if (items.length > 0) {
        await log({
          module: "GASTOS",
          action: "REORDER",
          entityType: "BILL",
          title: "Contas reordenadas",
          description: `${items.length} itens`,
          meta: { count: items.length },
        });
      }
    },
    onError: () => {
      toast.error("Falha ao reordenar.");
    },
  });
}
