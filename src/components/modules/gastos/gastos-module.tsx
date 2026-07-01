"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import { AiBulkInsert } from "@/components/cyber/ai-bulk-insert";
import { BillItem, type BillT } from "./bill-item";
import { BudgetBlockItem, type BudgetBlockT } from "./budget-block-item";
import { useLog } from "@/hooks/use-log";
import { useReorderGastos } from "@/hooks/use-reorder-gastos";
import { toast } from "sonner";
import { diffDaysFromNow } from "@/lib/date";
import { cn } from "@/lib/utils";

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    v || 0
  );

interface GastosData {
  settings: {
    id: string;
    salary: number;
    currency: string;
    monthKey: string | null;
  };
  blocks: BudgetBlockT[];
  bills: BillT[];
}

const COLOR_OPTIONS = [
  { value: "cyan", hex: "#22e5ff", label: "Cyan" },
  { value: "magenta", hex: "#ff2d95", label: "Magenta" },
  { value: "purple", hex: "#b14dff", label: "Purple" },
  { value: "green", hex: "#2bff88", label: "Green" },
  { value: "amber", hex: "#ffb627", label: "Amber" },
  { value: "red", hex: "#ff3b5c", label: "Red" },
  { value: "blue", hex: "#4d8aff", label: "Blue" },
];

export function GastosModule() {
  const qc = useQueryClient();
  const { log } = useLog();
  const reorder = useReorderGastos();

  // DnD sensors — PointerSensor requires 5px movement before activating
  // so clicks on the orb / buttons / grip don't accidentally start a drag.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const { data, isLoading } = useQuery<GastosData>({
    queryKey: ["gastos"],
    queryFn: async () => {
      const res = await fetch("/api/gastos");
      return res.json();
    },
  });

  const settings = data?.settings;
  const blocks = data?.blocks ?? [];
  const bills = data?.bills ?? [];
  const salary = settings?.salary ?? 0;

  // bill form state
  const [newLabel, setNewLabel] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newDue, setNewDue] = useState("");
  const [newCat, setNewCat] = useState("");
  const [newRecurring, setNewRecurring] = useState(false);
  const [billTab, setBillTab] = useState<"all" | "pending" | "paid">("all");

  // salary dialog
  const [salaryOpen, setSalaryOpen] = useState(false);
  const [salaryInput, setSalaryInput] = useState("");

  // block dialog
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockLabel, setBlockLabel] = useState("");
  const [blockAmount, setBlockAmount] = useState("");
  const [blockColor, setBlockColor] = useState("cyan");

  // stats
  const totalCommitted = blocks.reduce((s, b) => s + b.amount, 0);
  const pendingBills = bills.filter((b) => b.status === "PENDENTE");
  const overdueBills = pendingBills.filter(
    (b) => b.dueDate && diffDaysFromNow(b.dueDate) > 0
  );
  const pendingTotal = pendingBills.reduce((s, b) => s + b.amount, 0);
  const overdueTotal = overdueBills.reduce((s, b) => s + b.amount, 0);
  const leftover = salary - totalCommitted - pendingTotal;

  // Sort: pending first by `order` asc (DnD-managed) with createdAt desc as
  // tiebreaker (so newly-created bills with default order=0 still stack
  // newest-first), then paid by paidAt desc.
  const sortedBills = (() => {
    const p = [...pendingBills].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
    const paid = bills
      .filter((b) => b.status === "PAGO")
      .sort(
        (a, b) =>
          new Date(b.paidAt ?? b.createdAt).getTime() -
          new Date(a.paidAt ?? a.createdAt).getTime()
      );
    return [...p, ...paid];
  })();

  const filteredBills = sortedBills.filter((b) => {
    if (billTab === "pending") return b.status === "PENDENTE";
    if (billTab === "paid") return b.status === "PAGO";
    return true;
  });

  // DnD reorder handler — only fires when billTab === "pending"
  // (the list is wrapped in DndContext + SortableContext only in that tab).
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = filteredBills.findIndex((b) => b.id === active.id);
    const newIndex = filteredBills.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(filteredBills, oldIndex, newIndex);
    // Renumber visible pendentes 0..N-1 in their new visual order.
    const items = reordered.map((b, i) => ({ id: b.id, order: i }));

    // Optimistic update — patch the `order` field of affected bills in
    // the cache (preserving `settings` + `blocks`) so the list instantly
    // reflects the new order. The server's response will reconcile any drift.
    qc.setQueryData<GastosData>(["gastos"], (old) => {
      if (!old) return old;
      const orderMap = new Map(items.map((it) => [it.id, it.order]));
      const newBills = old.bills.map((b) =>
        orderMap.has(b.id) ? { ...b, order: orderMap.get(b.id)! } : b
      );
      return { ...old, bills: newBills };
    });

    reorder.mutate(items);
  };

  const saveSalary = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/gastos/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salary: Number(salaryInput) || 0 }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "GASTOS",
        action: "UPDATE",
        entityType: "EXPENSE_SETTINGS",
        title: `Salário atualizado: ${fmtBRL(Number(salaryInput) || 0)}`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Salário atualizado.");
      setSalaryOpen(false);
    },
  });

  const createBill = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/gastos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newLabel,
          amount: Number(newAmount) || 0,
          dueDate: newDue || null,
          category: newCat || null,
          recurring: newRecurring,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async (d) => {
      await log({
        module: "GASTOS",
        action: "CREATE",
        entityId: d.bill?.id,
        entityType: "BILL",
        title: `Conta criada: "${d.bill?.label}" · ${fmtBRL(d.bill?.amount ?? 0)}`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      setNewLabel("");
      setNewAmount("");
      setNewDue("");
      setNewCat("");
      setNewRecurring(false);
      toast.success("Conta criada.");
    },
  });

  const createBlock = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/gastos/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: blockLabel,
          amount: Number(blockAmount) || 0,
          color: blockColor,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async (d) => {
      await log({
        module: "GASTOS",
        action: "CREATE",
        entityId: d.block?.id,
        entityType: "BUDGET_BLOCK",
        title: `Bloco criado: "${d.block?.label}" · ${fmtBRL(d.block?.amount ?? 0)}`,
      });
      qc.invalidateQueries({ queryKey: ["gastos"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      setBlockLabel("");
      setBlockAmount("");
      setBlockColor("cyan");
      toast.success("Bloco orçamentário criado.");
      setBlockOpen(false);
    },
  });

  return (
    <div className="space-y-5">
      {/* HEADER + SALARY + STATS */}
      <NeonCard accent="red" className="relative overflow-hidden p-5">
        <div className="absolute inset-0 grid-bg opacity-20" />
        <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#ff3b5c]/10 blur-3xl" />
        <div className="relative">
          <NeonHeader
            title="Gastos"
            accent="red"
            subtitle="Salário, blocos orçamentários e contas a pagar com máquina de estados PENDENTE ⇄ PAGO"
            icon={<Icon name="Wallet" size={20} />}
          />

          {/* salary + stats grid */}
          <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {/* salary card */}
            <div className="lg:col-span-1 rounded-xl border border-[#ff3b5c]/40 bg-[#ff3b5c]/5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Salário mensal
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-[#22e5ff] hover:text-[#22e5ff]"
                  onClick={() => {
                    setSalaryInput(String(salary || ""));
                    setSalaryOpen(true);
                  }}
                >
                  <Icon name="Pencil" size={12} className="mr-1" />
                  Editar
                </Button>
              </div>
              <div className="mt-1 font-display text-3xl font-extrabold text-[#ff3b5c] text-glow-cyan">
                {fmtBRL(salary)}
              </div>
              <div className="mt-1 text-[10px] text-muted-foreground">
                {settings?.currency ?? "BRL"} · referência{" "}
                {settings?.monthKey ?? "mês atual"}
              </div>
            </div>

            {/* stats */}
            <div className="grid grid-cols-2 gap-2 lg:col-span-2 lg:grid-cols-4">
              <StatChip
                label="Blocos"
                value={String(blocks.length)}
                hex="#b14dff"
                icon="Layers"
              />
              <StatChip
                label="Comprometido"
                value={fmtBRL(totalCommitted)}
                hex="#ffb627"
                icon="TrendingDown"
              />
              <StatChip
                label="A pagar"
                value={fmtBRL(pendingTotal)}
                hex="#22e5ff"
                icon="ReceiptText"
              />
              <StatChip
                label="Vencidas"
                value={fmtBRL(overdueTotal)}
                hex="#ff3b5c"
                icon="AlertTriangle"
                pulse={overdueBills.length > 0}
              />
            </div>
          </div>

          {/* leftover bar */}
          {salary > 0 && (
            <div className="relative mt-4 rounded-xl border border-border/40 bg-card/30 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.2em] text-muted-foreground">
                  Saldo projetado
                </span>
                <span
                  className={cn(
                    "font-display text-base font-bold",
                    leftover >= 0 ? "text-[#2bff88]" : "text-[#ff3b5c]"
                  )}
                >
                  {leftover >= 0 ? "+" : ""}
                  {fmtBRL(leftover)}
                </span>
              </div>
              <div className="relative h-2 overflow-hidden rounded-full bg-card/60">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{
                    width: `${Math.min(
                      100,
                      ((totalCommitted + pendingTotal) / salary) * 100
                    )}%`,
                  }}
                  transition={{ duration: 0.5 }}
                  className="h-full rounded-full"
                  style={{
                    background:
                      leftover >= 0
                        ? "linear-gradient(90deg, #ffb627, #ff3b5c)"
                        : "linear-gradient(90deg, #ff3b5c, #ff2d95)",
                    boxShadow: "0 0 12px rgba(255,59,92,0.5)",
                  }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[9px] text-muted-foreground">
                <span>{fmtBRL(0)}</span>
                <span>{fmtBRL(salary)}</span>
              </div>
            </div>
          )}

          {overdueBills.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-3 flex items-center gap-2 rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 p-3 text-sm text-[#ff3b5c]"
            >
              <Icon name="AlertTriangle" size={16} className="animate-pulse-glow" />
              <span>
                <strong>{overdueBills.length}</strong> conta(s) vencida(s) totalizando{" "}
                <strong>{fmtBRL(overdueTotal)}</strong>.
              </span>
            </motion.div>
          )}
        </div>
      </NeonCard>

      {/* BUDGET BLOCKS */}
      <NeonCard accent="red" className="p-5">
        <NeonHeader
          title="Blocos Orçamentários"
          accent="red"
          subtitle="Distribua seu salário em categorias. A barra mostra o % do salário comprometido."
          icon={<Icon name="Layers" size={20} />}
          right={
            <Button
              onClick={() => setBlockOpen(true)}
              className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
            >
              <Icon name="Plus" size={14} className="mr-1.5" />
              Adicionar bloco
            </Button>
          }
        />
        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
          {isLoading && (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl border border-border/30 bg-card/30"
                />
              ))}
            </div>
          )}
          {!isLoading && blocks.length === 0 && (
            <div
              className="empty-state-container rounded-lg border border-dashed border-[#ff3b5c]/40"
              style={{ "--card-accent": "#ff3b5c" } as React.CSSProperties}
            >
              <Icon
                name="Layers"
                size={32}
                className="empty-icon mx-auto mb-2 text-[#ff3b5c]"
              />
              <p className="empty-text glitch-empty text-sm text-[#ff3b5c]">
                Nenhum bloco orçamentário. Clique em &ldquo;Adicionar bloco&rdquo; para
                começar a distribuir seu salário.
              </p>
            </div>
          )}
          <AnimatePresence mode="popLayout">
            {blocks.map((b) => (
              <BudgetBlockItem key={b.id} block={b} salary={salary} />
            ))}
          </AnimatePresence>
        </div>

        {blocks.length > 0 && (
          <div
            className={cn(
              "mt-4 flex items-center justify-between rounded-lg border p-3 text-sm",
              leftover >= 0
                ? "border-[#2bff88]/30 bg-[#2bff88]/5 text-[#2bff88]"
                : "border-[#ff3b5c]/40 bg-[#ff3b5c]/10 text-[#ff3b5c]"
            )}
          >
            <span className="flex items-center gap-2 uppercase tracking-[0.2em] text-[10px]">
              <Icon
                name={leftover >= 0 ? "TrendingUp" : "TrendingDown"}
                size={14}
              />
              {leftover >= 0 ? "Sobra projetada" : "Déficit projetado"}
            </span>
            <span className="font-display text-base font-bold">
              {leftover >= 0 ? "+" : "-"}
              {fmtBRL(Math.abs(leftover))}
            </span>
          </div>
        )}
      </NeonCard>

      {/* BILLS */}
      <NeonCard accent="red" className="p-5">
        <NeonHeader
          title="Contas a Pagar"
          accent="red"
          subtitle="Máquina de estados: PENDENTE → PAGO · clique na bolinha para alternar"
          icon={<Icon name="ReceiptText" size={20} />}
          right={
            <AiBulkInsert
              module="GASTOS"
              accentHex="#ff3b5c"
              endpoint="/api/gastos/ai-bulk"
              invalidateKeys={[["gastos"], ["logs"]]}
              triggerLabel="Inserção em massa IA"
            />
          }
        />

        {/* add form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newLabel.trim()) createBill.mutate();
          }}
          className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
        >
          <div className="relative sm:col-span-4">
            <Icon
              name="FileText"
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#ff3b5c]"
            />
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Descrição da conta..."
              className="border-[#ff3b5c]/30 bg-card/60 pl-9 focus-visible:border-[#ff3b5c]/60"
            />
          </div>
          <div className="relative sm:col-span-2">
            <Icon
              name="DollarSign"
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#ff3b5c]"
            />
            <Input
              type="number"
              step="0.01"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="0,00"
              className="border-[#ff3b5c]/30 bg-card/60 pl-9 focus-visible:border-[#ff3b5c]/60"
            />
          </div>
          <Input
            type="date"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="border-[#ff3b5c]/30 bg-card/60 focus-visible:border-[#ff3b5c]/60 sm:col-span-2"
          />
          <Input
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="categoria"
            className="border-[#ff3b5c]/30 bg-card/60 focus-visible:border-[#ff3b5c]/60 sm:col-span-2"
          />
          <Button
            type="submit"
            disabled={createBill.isPending || !newLabel.trim()}
            className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25 sm:col-span-2"
          >
            <Icon name="Plus" size={14} className="mr-1.5" />
            Adicionar
          </Button>
        </form>

        <div className="mt-3 flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch
              checked={newRecurring}
              onCheckedChange={setNewRecurring}
            />
            Conta recorrente
          </label>
          <span className="text-[10px] text-muted-foreground">
            💡 Botão direito em qualquer item → menu de contexto (Editar, Excluir, Link Externo/Interno, Marcar como pago).
          </span>
        </div>

        {/* tabs */}
        <div className="mt-4 flex items-center gap-1 rounded-lg border border-border/40 bg-card/30 p-1">
          {[
            { id: "all", label: "Todas", count: bills.length },
            { id: "pending", label: "Pendentes", count: pendingBills.length },
            {
              id: "paid",
              label: "Pagas",
              count: bills.filter((b) => b.status === "PAGO").length,
            },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setBillTab(t.id as typeof billTab)}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all",
                billTab === t.id
                  ? "bg-[#ff3b5c]/15 text-[#ff3b5c]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {/* hint visual: only on Pendentes tab */}
        {billTab === "pending" && (
          <div className="mt-4 mb-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Icon name="GripVertical" size={11} />
            <span>Arraste para reordenar · prioridade de pagamento</span>
          </div>
        )}

        {/* list */}
        <div className="mt-4 max-h-[36rem] space-y-2 overflow-y-auto pr-1">
          {isLoading && (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl border border-border/30 bg-card/30"
                />
              ))}
            </div>
          )}
          {!isLoading && filteredBills.length === 0 && (
            <div
              className="empty-state-container rounded-lg border border-dashed border-[#ff3b5c]/40"
              style={{ "--card-accent": "#ff3b5c" } as React.CSSProperties}
            >
              <Icon
                name="ReceiptText"
                size={32}
                className="empty-icon mx-auto mb-2 text-[#ff3b5c]"
              />
              <p className="empty-text glitch-empty text-sm text-[#ff3b5c]">
                {billTab === "paid"
                  ? "Nenhuma conta paga ainda."
                  : billTab === "pending"
                  ? "Nenhuma conta pendente. Tudo em dia!"
                  : "Nenhuma conta registrada. Adicione acima ou use a inserção em massa via IA."}
              </p>
            </div>
          )}
          {billTab === "pending" &&
          !isLoading &&
          filteredBills.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={filteredBills.map((b) => b.id)}
                strategy={verticalListSortingStrategy}
              >
                <AnimatePresence mode="popLayout">
                  {filteredBills.map((b) => (
                    <BillItem key={b.id} bill={b} sortable />
                  ))}
                </AnimatePresence>
              </SortableContext>
            </DndContext>
          ) : (
            <AnimatePresence mode="popLayout">
              {filteredBills.map((b) => (
                <BillItem key={b.id} bill={b} />
              ))}
            </AnimatePresence>
          )}
        </div>
      </NeonCard>

      {/* SALARY DIALOG */}
      <Dialog open={salaryOpen} onOpenChange={setSalaryOpen}>
        <DialogContent className="border-[#ff3b5c]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#ff3b5c]">
              Editar salário mensal
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <label className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Valor (R$)
            </label>
            <Input
              type="number"
              step="0.01"
              value={salaryInput}
              onChange={(e) => setSalaryInput(e.target.value)}
              placeholder="0,00"
              className="border-[#ff3b5c]/30 bg-card/60 focus-visible:border-[#ff3b5c]/60"
            />
            <p className="text-[10px] text-muted-foreground">
              O salário é usado para calcular o % comprometido em cada bloco
              orçamentário e o saldo projetado.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setSalaryOpen(false)}
              className="text-muted-foreground"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => saveSalary.mutate()}
              disabled={saveSalary.isPending}
              className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
            >
              <Icon name="Save" size={14} className="mr-1.5" />
              {saveSalary.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* BLOCK DIALOG */}
      <Dialog open={blockOpen} onOpenChange={setBlockOpen}>
        <DialogContent className="border-[#ff3b5c]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#ff3b5c]">
              Novo bloco orçamentário
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Rótulo
              </label>
              <Input
                value={blockLabel}
                onChange={(e) => setBlockLabel(e.target.value)}
                placeholder="ex: Moradia, Alimentação, Lazer..."
                className="border-[#ff3b5c]/30 bg-card/60 focus-visible:border-[#ff3b5c]/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Valor (R$)
              </label>
              <Input
                type="number"
                step="0.01"
                value={blockAmount}
                onChange={(e) => setBlockAmount(e.target.value)}
                placeholder="0,00"
                className="border-[#ff3b5c]/30 bg-card/60 focus-visible:border-[#ff3b5c]/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Cor
              </label>
              <Select value={blockColor} onValueChange={setBlockColor}>
                <SelectTrigger className="bg-card/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#0b0b1c]/95">
                  {COLOR_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{
                            background: o.hex,
                            boxShadow: `0 0 6px ${o.hex}`,
                          }}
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
              onClick={() => setBlockOpen(false)}
              className="text-muted-foreground"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => createBlock.mutate()}
              disabled={createBlock.isPending || !blockLabel.trim()}
              className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
            >
              <Icon name="Plus" size={14} className="mr-1.5" />
              {createBlock.isPending ? "Criando..." : "Criar bloco"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatChip({
  label,
  value,
  hex,
  icon,
  pulse,
}: {
  label: string;
  value: string;
  hex: string;
  icon: string;
  pulse?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border bg-card/30 p-2.5",
        pulse && "animate-pulse-glow"
      )}
      style={{ borderColor: `${hex}33` }}
    >
      <div className="flex items-center gap-1.5">
        <Icon name={icon} size={12} style={{ color: hex }} />
        <span className="text-[9px] uppercase tracking-[0.15em] text-muted-foreground">
          {label}
        </span>
      </div>
      <div
        className="mt-1 font-display text-base font-bold truncate"
        style={{ color: hex }}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}
