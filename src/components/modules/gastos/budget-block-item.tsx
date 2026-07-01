"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { StandardContextMenu } from "@/components/cyber/standard-context-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLog } from "@/hooks/use-log";
import { ACCENT_HEX } from "@/lib/modules";

export interface BudgetBlockT {
  id: string;
  label: string;
  amount: number;
  color: string;
  percentage: number | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    v || 0
  );

const COLOR_OPTIONS = [
  { value: "cyan", hex: "#22e5ff", label: "Cyan" },
  { value: "magenta", hex: "#ff2d95", label: "Magenta" },
  { value: "purple", hex: "#b14dff", label: "Purple" },
  { value: "green", hex: "#2bff88", label: "Green" },
  { value: "amber", hex: "#ffb627", label: "Amber" },
  { value: "red", hex: "#ff3b5c", label: "Red" },
  { value: "blue", hex: "#4d8aff", label: "Blue" },
];

function colorHex(c: string): string {
  const found = COLOR_OPTIONS.find((o) => o.value === c);
  return found ? found.hex : "#22e5ff";
}

interface Props {
  block: BudgetBlockT;
  salary: number;
}

export function BudgetBlockItem({ block, salary }: Props) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [editing, setEditing] = useState(false);
  const [editLabel, setEditLabel] = useState(block.label);
  const [editAmount, setEditAmount] = useState(String(block.amount));
  const [editColor, setEditColor] = useState(block.color);

  const hex = colorHex(block.color);
  const pct =
    salary > 0 ? Math.min(100, (block.amount / salary) * 100) : 0;
  const pctNum = salary > 0 ? (block.amount / salary) * 100 : 0;

  const remove = useMutation({
    mutationFn: async () => {
      await fetch(`/api/gastos/block/${block.id}`, { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "DELETE",
        entityId: block.id,
        entityType: "BUDGET_BLOCK",
        title: `Bloco removido: "${block.label}"`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Bloco orçamentário removido.");
    },
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/gastos/block/${block.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: editLabel,
          amount: Number(editAmount) || 0,
          color: editColor,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "UPDATE",
        entityId: block.id,
        entityType: "BUDGET_BLOCK",
        title: `Bloco editado: "${block.label}"`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Bloco atualizado.");
      setEditing(false);
    },
  });

  return (
    <>
      <StandardContextMenu
        ownerModule="GASTOS"
        ownerEntityId={block.id}
        accentHex="#ff3b5c"
        onEdit={() => {
          setEditLabel(block.label);
          setEditAmount(String(block.amount));
          setEditColor(block.color);
          setEditing(true);
        }}
        onDelete={() => remove.mutate()}
      >
        <motion.div
          layout
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -10 }}
          className="neon-card-hover group relative overflow-hidden rounded-xl border bg-card/30 p-3"
          style={{ "--card-accent": hex, borderColor: `${hex}40` } as React.CSSProperties}
        >
          {/* accent stripe */}
          <div
            className="absolute left-0 top-0 h-full w-1"
            style={{ background: hex, boxShadow: `0 0 12px ${hex}` }}
          />

          <div className="flex items-center gap-3 pl-2">
            {/* color swatch */}
            <div
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border"
              style={{
                borderColor: `${hex}66`,
                background: `${hex}18`,
                color: hex,
              }}
            >
              <Icon name="Layers" size={16} />
            </div>

            {/* label + percent */}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-foreground">
                {block.label}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                <span
                  className="font-mono font-bold"
                  style={{ color: hex }}
                >
                  {pctNum.toFixed(1)}%
                </span>
                <span>do salário</span>
              </div>
            </div>

            {/* amount */}
            <div
              className="shrink-0 font-display text-sm font-bold"
              style={{ color: hex }}
            >
              {fmtBRL(block.amount)}
            </div>

            {/* actions */}
            <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-[#22e5ff]"
                onClick={() => {
                  setEditLabel(block.label);
                  setEditAmount(String(block.amount));
                  setEditColor(block.color);
                  setEditing(true);
                }}
              >
                <Icon name="Pencil" size={14} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-[#ff3b5c]"
                onClick={() => remove.mutate()}
              >
                <Icon name="Trash2" size={14} />
              </Button>
            </div>
          </div>

          {/* progress bar */}
          {salary > 0 && (
            <div className="mt-2 pl-2">
              <div className="relative h-1.5 overflow-hidden rounded-full bg-card/60">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  className="h-full rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${hex}99, ${hex})`,
                    boxShadow: `0 0 10px ${hex}`,
                  }}
                />
              </div>
            </div>
          )}
        </motion.div>
      </StandardContextMenu>

      {/* edit dialog */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="border-[#ff3b5c]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#ff3b5c]">
              Editar bloco orçamentário
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Rótulo
              </label>
              <Input
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                className="bg-card/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Valor (R$)
              </label>
              <Input
                type="number"
                step="0.01"
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                className="bg-card/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Cor
              </label>
              <Select value={editColor} onValueChange={setEditColor}>
                <SelectTrigger className="bg-card/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#0b0b1c]/95">
                  {COLOR_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ background: o.hex, boxShadow: `0 0 6px ${o.hex}` }}
                        />
                        {o.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setEditing(false)}
              className="text-muted-foreground"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => saveEdit.mutate()}
              disabled={saveEdit.isPending || !editLabel.trim()}
              className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
            >
              <Icon name="Save" size={14} className="mr-1.5" />
              {saveEdit.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
