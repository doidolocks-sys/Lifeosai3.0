"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { GripVertical } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Icon } from "@/components/cyber/icon";
import { StandardContextMenu } from "@/components/cyber/standard-context-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ContextMenuItem } from "@/components/ui/context-menu";
import { toast } from "sonner";
import { useLog } from "@/hooks/use-log";
import { diffDaysFromNow } from "@/lib/date";
import { cn } from "@/lib/utils";

export interface BillT {
  id: string;
  label: string;
  amount: number;
  dueDate: string | null;
  status: "PENDENTE" | "PAGO";
  category: string | null;
  paidAt: string | null;
  recurring: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    v || 0
  );

interface Props {
  bill: BillT;
  /** When true, the item becomes a dnd-kit sortable (renders grip handle + applies transform). */
  sortable?: boolean;
}

/**
 * Public entrypoint. Splits into a sortable-aware wrapper and the plain content
 * so we can call `useSortable` only when actually inside a SortableContext.
 */
export function BillItem({ bill, sortable = false }: Props) {
  if (!sortable) return <BillItemContent bill={bill} />;
  return <SortableBillItem bill={bill} />;
}

/** Wrapper that wires up dnd-kit and forwards the state to BillItemContent. */
function SortableBillItem({ bill }: { bill: BillT }) {
  const sortable = useSortable({ id: bill.id });
  return (
    <BillItemContent
      bill={bill}
      dnd={{
        setNodeRef: sortable.setNodeRef,
        attributes: sortable.attributes,
        listeners: sortable.listeners,
        transform: sortable.transform,
        transition: sortable.transition,
        isDragging: sortable.isDragging,
      }}
    />
  );
}

interface DndState {
  setNodeRef: (el: HTMLElement | null) => void;
  attributes: Record<string, unknown>;
  listeners: Record<string, unknown>;
  transform: { x: number; y: number; scaleX: number; scaleY: number } | null;
  transition: string | null;
  isDragging: boolean;
}

interface ContentProps {
  bill: BillT;
  dnd?: DndState;
}

function BillItemContent({ bill, dnd }: ContentProps) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [editing, setEditing] = useState(false);
  const [editLabel, setEditLabel] = useState(bill.label);
  const [editAmount, setEditAmount] = useState(String(bill.amount));
  const [editDueDate, setEditDueDate] = useState(
    bill.dueDate ? bill.dueDate.slice(0, 10) : ""
  );
  const [editCategory, setEditCategory] = useState(bill.category ?? "");
  const [editRecurring, setEditRecurring] = useState(bill.recurring);

  const isPaid = bill.status === "PAGO";
  const accentHex = isPaid ? "#2bff88" : "#ffb627";

  // overdue calculation
  const isOverdue =
    !isPaid &&
    bill.dueDate &&
    diffDaysFromNow(bill.dueDate) > 0;
  const overdueDays = isOverdue ? diffDaysFromNow(bill.dueDate!) : 0;
  const dueInDays =
    !isPaid && bill.dueDate ? -diffDaysFromNow(bill.dueDate) : null;

  const pay = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/gastos/bill/${bill.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay" }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "STATUS_CHANGE",
        entityId: bill.id,
        entityType: "BILL",
        title: `Conta paga: "${bill.label}" · ${fmtBRL(bill.amount)}`,
        description: "PENDENTE → PAGO",
        meta: { from: "PENDENTE", to: "PAGO" },
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Conta marcada como paga.");
    },
  });

  const unpay = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/gastos/bill/${bill.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unpay" }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "STATUS_CHANGE",
        entityId: bill.id,
        entityType: "BILL",
        title: `Conta reaberta: "${bill.label}"`,
        description: "PAGO → PENDENTE",
        meta: { from: "PAGO", to: "PENDENTE" },
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      await fetch(`/api/gastos/bill/${bill.id}`, { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "DELETE",
        entityId: bill.id,
        entityType: "BILL",
        title: `Conta removida: "${bill.label}"`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Conta removida.");
    },
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/gastos/bill/${bill.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: editLabel,
          amount: Number(editAmount) || 0,
          dueDate: editDueDate || null,
          category: editCategory || null,
          recurring: editRecurring,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "UPDATE",
        entityId: bill.id,
        entityType: "BILL",
        title: `Conta editada: "${bill.label}"`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Conta atualizada.");
      setEditing(false);
    },
  });

  const openEdit = () => {
    setEditLabel(bill.label);
    setEditAmount(String(bill.amount));
    setEditDueDate(bill.dueDate ? bill.dueDate.slice(0, 10) : "");
    setEditCategory(bill.category ?? "");
    setEditRecurring(bill.recurring);
    setEditing(true);
  };

  // Only apply dnd-kit transform when actively dragging — otherwise leave
  // motion.div's internal transform alone so framer-motion can animate
  // initial/animate/exit + layout freely.
  const dndTransform = dnd?.transform
    ? CSS.Transform.toString(dnd.transform)
    : undefined;
  const dndTransition = dnd?.transition ?? undefined;

  return (
    <>
      <StandardContextMenu
        ownerModule="GASTOS"
        ownerEntityId={bill.id}
        accentHex="#ff3b5c"
        onEdit={openEdit}
        onDelete={() => remove.mutate()}
        extraItems={
          isPaid ? (
            <ContextMenuItem
              onClick={() => unpay.mutate()}
              className="text-[#ffb627] focus:bg-[#ffb627]/10 focus:text-[#ffb627]"
            >
              <Icon name="RotateCcw" size={14} className="mr-2" />
              Desfazer pagamento
            </ContextMenuItem>
          ) : (
            <ContextMenuItem
              onClick={() => pay.mutate()}
              className="text-[#2bff88] focus:bg-[#2bff88]/10 focus:text-[#2bff88]"
            >
              <Icon name="CheckCircle2" size={14} className="mr-2" />
              Marcar como pago
            </ContextMenuItem>
          )
        }
      >
        <motion.div
          ref={dnd?.setNodeRef}
          layout
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.18 }}
          className={cn(
            "neon-card-hover group relative flex items-center gap-3 rounded-xl border bg-card/30 p-3",
            isPaid && "opacity-70",
            dnd?.isDragging &&
              "z-50 border-[#ff3b5c]/60 shadow-[0_0_24px_rgba(255,59,92,0.35)]"
          )}
          style={{
            "--card-accent": accentHex,
            borderColor: `${accentHex}40`,
            boxShadow: isOverdue ? `0 0 16px #ff3b5c22` : undefined,
            ...(dndTransform
              ? { transform: dndTransform, transition: dndTransition }
              : {}),
            ...(dnd?.isDragging ? { touchAction: "none" } : {}),
          } as React.CSSProperties}
          {...(dnd?.attributes ?? {})}
        >
          {/* state machine orb */}
          <button
            onClick={() => (isPaid ? unpay.mutate() : pay.mutate())}
            title={isPaid ? "Desfazer pagamento" : "Marcar como pago"}
            aria-label={
              isPaid ? "Desfazer pagamento" : "Marcar conta como paga"
            }
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-all hover:scale-110",
              isPaid
                ? "border-[#2bff88] bg-[#2bff88]/30"
                : isOverdue
                ? "border-[#ff3b5c] bg-[#ff3b5c]/15 animate-pulse-glow"
                : "border-[#ffb627]/60 bg-transparent hover:border-[#2bff88]"
            )}
          >
            <Icon
              name={isPaid ? "Check" : "Circle"}
              size={14}
              strokeWidth={3}
              className={isPaid ? "text-[#2bff88]" : "text-[#ffb627]"}
            />
          </button>

          {/* DRAG GRIP HANDLE — only when sortable */}
          {dnd && (
            <button
              type="button"
              aria-label="Arraste para reordenar"
              className="shrink-0 cursor-grab text-muted-foreground/40 outline-none active:cursor-grabbing group-hover:text-muted-foreground"
              {...dnd.listeners}
            >
              <GripVertical size={14} />
            </button>
          )}

          {/* content */}
          <div className="min-w-0 flex-1">
            <div
              className={cn(
                "text-sm font-medium text-foreground",
                isPaid && "line-through"
              )}
            >
              {bill.label}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
              {bill.dueDate && (
                <span
                  className={cn(
                    "flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono font-semibold",
                    isPaid
                      ? "border-[#2bff88]/40 bg-[#2bff88]/10 text-[#2bff88]"
                      : isOverdue
                      ? "border-[#ff3b5c]/60 bg-[#ff3b5c]/15 text-[#ff3b5c]"
                      : dueInDays !== null && dueInDays <= 3
                      ? "border-[#ffb627]/50 bg-[#ffb627]/10 text-[#ffb627]"
                      : "border-[#22e5ff]/30 bg-[#22e5ff]/10 text-[#22e5ff]"
                  )}
                >
                  <Icon name="CalendarClock" size={10} />
                  {new Date(bill.dueDate).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                  })}
                  {isPaid && bill.paidAt && (
                    <span className="ml-1 text-[#2bff88]/80">
                      · pago {diffDaysFromNow(bill.paidAt)}d atrás
                    </span>
                  )}
                  {isOverdue && (
                    <span className="ml-1 font-bold">
                      · {overdueDays}d em atraso
                    </span>
                  )}
                  {!isPaid && dueInDays !== null && dueInDays > 0 && (
                    <span className="ml-1 opacity-70">· em {dueInDays}d</span>
                  )}
                </span>
              )}
              {bill.category && (
                <span className="rounded-full border border-[#b14dff]/30 bg-[#b14dff]/10 px-2 py-0.5 uppercase tracking-wider text-[#b14dff]">
                  {bill.category}
                </span>
              )}
              {bill.recurring && (
                <span className="flex items-center gap-1 rounded-full border border-[#22e5ff]/30 bg-[#22e5ff]/10 px-2 py-0.5 text-[#22e5ff]">
                  <Icon name="RefreshCw" size={10} />
                  recorrente
                </span>
              )}
            </div>
          </div>

          {/* amount */}
          <div
            className="shrink-0 text-right font-display text-sm font-bold"
            style={{ color: isPaid ? "#2bff88" : "#ff3b5c" }}
          >
            {fmtBRL(bill.amount)}
          </div>

          {/* actions */}
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#22e5ff]"
              onClick={openEdit}
              aria-label="Editar conta"
            >
              <Icon name="Pencil" size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#ff3b5c]"
              onClick={() => remove.mutate()}
              aria-label="Excluir conta"
            >
              <Icon name="Trash2" size={14} />
            </Button>
          </div>
        </motion.div>
      </StandardContextMenu>

      {/* edit dialog */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="border-[#ff3b5c]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#ff3b5c]">
              Editar conta
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Descrição
              </label>
              <Input
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                className="bg-card/60"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                  Vencimento
                </label>
                <Input
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className="bg-card/60"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Categoria
              </label>
              <Input
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                placeholder="moradia, utilidades..."
                className="bg-card/60"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[#22e5ff]/30 bg-[#22e5ff]/5 p-3">
              <div className="flex items-center gap-2">
                <Icon name="RefreshCw" size={14} className="text-[#22e5ff]" />
                <span className="text-sm">Conta recorrente</span>
              </div>
              <Switch checked={editRecurring} onCheckedChange={setEditRecurring} />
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
