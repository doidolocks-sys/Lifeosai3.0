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
import { AiBulkInsert } from "@/components/cyber/ai-bulk-insert";
import { PrazoTaskItem, type DeadlineTaskT } from "./task-item";
import { useLog } from "@/hooks/use-log";
import { useReorderPrazo } from "@/hooks/use-reorder-prazo";
import { toast } from "sonner";
import { addDays } from "@/lib/date";
import { cn } from "@/lib/utils";

interface PrazoData {
  tasks: DeadlineTaskT[];
}

export function PrazoModule() {
  const qc = useQueryClient();
  const { log } = useLog();
  const reorder = useReorderPrazo();

  // DnD sensors — PointerSensor requires 5px movement before activating
  // so clicks on the orb / buttons / grip don't accidentally start a drag.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const [newTitle, setNewTitle] = useState("");
  const [newDue, setNewDue] = useState(addDays(new Date(), 2).toISOString().slice(0, 10));
  const [prazoTab, setPrazoTab] = useState<"all" | "pending" | "done">("all");

  const { data, isLoading } = useQuery<PrazoData>({
    queryKey: ["prazo"],
    queryFn: async () => {
      const res = await fetch("/api/prazo");
      return res.json();
    },
  });
  const tasks = data?.tasks ?? [];

  const create = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/prazo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle, dueDate: newDue }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async (d) => {
      await log({
        module: "PRAZO",
        action: "CREATE",
        entityId: d.task?.id,
        entityType: "DEADLINE_TASK",
        title: `Tarefa com prazo criada: "${d.task?.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      setNewTitle("");
      setNewDue(addDays(new Date(), 2).toISOString().slice(0, 10));
      toast.success("Tarefa com prazo criada.");
    },
  });

  const pendingTasks = tasks.filter((t) => t.status === "PENDENTE");
  const doneTasks = tasks.filter((t) => t.status === "CONCLUIDA");
  const overdue = pendingTasks.filter(
    (t) => new Date(t.dueDate).getTime() < Date.now()
  );

  // Sort: pending first by `order` asc (DnD-managed) with createdAt desc as
  // tiebreaker (so newly-created tasks with default order=0 still stack
  // newest-first), then done by completedAt/createdAt desc.
  const sortedTasks = (() => {
    const p = [...pendingTasks].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
    const done = [...doneTasks].sort(
      (a, b) =>
        new Date(b.completedAt ?? b.createdAt).getTime() -
        new Date(a.completedAt ?? a.createdAt).getTime()
    );
    return [...p, ...done];
  })();

  const filteredTasks = sortedTasks.filter((t) => {
    if (prazoTab === "pending") return t.status === "PENDENTE";
    if (prazoTab === "done") return t.status === "CONCLUIDA";
    return true;
  });

  // DnD reorder handler — only fires when prazoTab === "pending"
  // (the list is wrapped in DndContext + SortableContext only in that tab).
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = filteredTasks.findIndex((t) => t.id === active.id);
    const newIndex = filteredTasks.findIndex((t) => t.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(filteredTasks, oldIndex, newIndex);
    // Renumber visible pendentes 0..N-1 in their new visual order.
    const items = reordered.map((t, i) => ({ id: t.id, order: i }));

    // Optimistic update — patch the `order` field of affected tasks in
    // the cache so the list instantly reflects the new order. The server's
    // response will reconcile any drift.
    qc.setQueryData<PrazoData>(["prazo"], (old) => {
      if (!old) return old;
      const orderMap = new Map(items.map((it) => [it.id, it.order]));
      const newTasks = old.tasks.map((t) =>
        orderMap.has(t.id) ? { ...t, order: orderMap.get(t.id)! } : t
      );
      return { ...old, tasks: newTasks };
    });

    reorder.mutate(items);
  };

  return (
    <div className="space-y-5">
      {/* HEADER + STATS */}
      <NeonCard accent="amber" className="p-5">
        <NeonHeader
          title="Tarefas com Prazo"
          accent="amber"
          subtitle="Tarefas não-diárias com data limite · contador de atraso automático"
          icon={<Icon name="CalendarClock" size={20} />}
        />
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatChip label="Pendentes" value={pendingTasks.length} hex="#ffb627" icon="Clock" />
          <StatChip label="Em atraso" value={overdue.length} hex="#ff3b5c" icon="AlertTriangle" />
          <StatChip label="Concluídas" value={doneTasks.length} hex="#2bff88" icon="CheckCircle2" />
          <StatChip label="Total" value={tasks.length} hex="#b14dff" icon="ListChecks" />
        </div>
        {overdue.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 p-3 text-sm text-[#ff3b5c]"
          >
            <Icon name="AlertTriangle" size={16} className="animate-pulse-glow" />
            <span>
              <strong>{overdue.length}</strong> tarefa(s) em atraso. Priorize estas!
            </span>
          </motion.div>
        )}
      </NeonCard>

      {/* ADD TASK + AI BULK */}
      <NeonCard accent="amber" className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTitle.trim()) create.mutate();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Icon
              name="Plus"
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#ffb627]"
            />
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nova tarefa com prazo..."
              className="border-[#ffb627]/30 bg-card/60 pl-9 focus-visible:border-[#ffb627]/60"
            />
          </div>
          <Input
            type="date"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="border-[#ffb627]/30 bg-card/60 sm:w-44"
          />
          <Button
            type="submit"
            disabled={create.isPending || !newTitle.trim()}
            className="border border-[#ffb627]/50 bg-[#ffb627]/15 text-[#ffb627] hover:bg-[#ffb627]/25"
          >
            <Icon name="Plus" size={14} className="mr-1.5" />
            Adicionar
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <AiBulkInsert
            module="PRAZO"
            accentHex="#ffb627"
            endpoint="/api/prazo/ai-bulk"
            invalidateKeys={[["prazo"], ["logs"]]}
            triggerLabel="Inserção em massa IA"
          />
          <span className="text-[10px] text-muted-foreground">
            💡 A IA extrai datas, valores e tags do texto colado. Prazo padrão: 2 dias. Botão direito → menu de contexto.
          </span>
        </div>
      </NeonCard>

      {/* LIST */}
      <NeonCard accent="amber" className="p-5">
        <NeonHeader
          title="Lista"
          accent="amber"
          subtitle="Pendentes primeiro (arraste para reordenar) · depois concluídas"
          icon={<Icon name="List" size={20} />}
        />

        {/* tabs */}
        <div className="mt-4 flex items-center gap-1 rounded-lg border border-border/40 bg-card/30 p-1">
          {[
            { id: "all", label: "Todas", count: tasks.length },
            { id: "pending", label: "Pendentes", count: pendingTasks.length },
            { id: "done", label: "Concluídas", count: doneTasks.length },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setPrazoTab(t.id as typeof prazoTab)}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-all",
                prazoTab === t.id
                  ? "bg-[#ffb627]/15 text-[#ffb627]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>

        {/* hint visual: only on Pendentes tab */}
        {prazoTab === "pending" && (
          <div className="mt-4 mb-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Icon name="GripVertical" size={11} />
            <span>Arraste para reordenar · prioridade de execução</span>
          </div>
        )}

        {/* list */}
        <div className="mt-4 max-h-[36rem] space-y-2 overflow-y-auto pr-1">
          {isLoading && (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl border border-border/30 bg-card/30" />
              ))}
            </div>
          )}
          {!isLoading && filteredTasks.length === 0 && (
            <div
              className="empty-state-container rounded-lg border border-dashed border-[#ffb627]/40"
              style={{ "--card-accent": "#ffb627" } as React.CSSProperties}
            >
              <Icon name="CalendarClock" size={32} className="empty-icon mx-auto mb-2 text-[#ffb627]" />
              <p className="empty-text glitch-empty text-sm text-[#ffb627]">
                {prazoTab === "done"
                  ? "Nenhuma tarefa concluída ainda."
                  : prazoTab === "pending"
                  ? "Nenhuma tarefa pendente. Tudo em dia!"
                  : "Nenhuma tarefa com prazo. Adicione acima ou use a inserção em massa via IA."}
              </p>
            </div>
          )}
          {prazoTab === "pending" &&
          !isLoading &&
          filteredTasks.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={filteredTasks.map((t) => t.id)}
                strategy={verticalListSortingStrategy}
              >
                <AnimatePresence mode="popLayout">
                  {filteredTasks.map((t) => (
                    <PrazoTaskItem key={t.id} task={t} sortable />
                  ))}
                </AnimatePresence>
              </SortableContext>
            </DndContext>
          ) : (
            <AnimatePresence mode="popLayout">
              {filteredTasks.map((t) => (
                <PrazoTaskItem key={t.id} task={t} />
              ))}
            </AnimatePresence>
          )}
        </div>
      </NeonCard>
    </div>
  );
}

function StatChip({
  label,
  value,
  hex,
  icon,
}: {
  label: string;
  value: number;
  hex: string;
  icon: string;
}) {
  return (
    <div className="rounded-lg border bg-card/30 p-2.5" style={{ borderColor: `${hex}33` }}>
      <div className="flex items-center gap-1.5">
        <Icon name={icon} size={12} style={{ color: hex }} />
        <span className="text-[9px] uppercase tracking-[0.15em] text-muted-foreground">{label}</span>
      </div>
      <div className="mt-1 font-display text-xl font-bold" style={{ color: hex }}>
        {value}
      </div>
    </div>
  );
}
