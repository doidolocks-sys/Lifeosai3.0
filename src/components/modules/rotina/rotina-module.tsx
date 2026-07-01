"use client";

import { useEffect, useState } from "react";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { TaskItem, type RoutineTaskT } from "./task-item";
import { AiBulkInsert } from "@/components/cyber/ai-bulk-insert";
import { useLog } from "@/hooks/use-log";
import { useReorderRotina } from "@/hooks/use-reorder-rotina";
import { toast } from "sonner";
import { isBefore, todayKey } from "@/lib/date";

type Filter = "PENDENTES" | "PULADAS" | "CONCLUIDAS" | "TODAS";

interface RotinaData {
  tasks: RoutineTaskT[];
  lastClosedDay: string | null;
  today: string;
}

export function RotinaModule() {
  const qc = useQueryClient();
  const { log } = useLog();
  const [filter, setFilter] = useState<Filter>("PENDENTES");
  const [newTitle, setNewTitle] = useState("");

  const reorder = useReorderRotina();

  // DnD sensors — PointerSensor requires 5px movement before activating
  // (so clicks on buttons/orbs inside the row don't start a drag).
  // KeyboardSensor enables accessible reordering with arrow keys.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const { data, isLoading } = useQuery<RotinaData>({
    queryKey: ["rotina"],
    queryFn: async () => {
      const res = await fetch("/api/rotina");
      return res.json();
    },
  });

  const tasks = data?.tasks ?? [];
  const today = data?.today ?? todayKey();
  const lastClosedDay = data?.lastClosedDay ?? null;

  // AUTO DAILY CYCLE — if a previous day was never closed, close it now.
  const closeDay = useMutation({
    mutationFn: async (day?: string) => {
      const res = await fetch("/api/rotina/close-day", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(day ? { day } : {}),
      });
      if (!res.ok) throw new Error("Falha no fechamento");
      return res.json();
    },
    onSuccess: async (d) => {
      if (d?.alreadyClosed) return;
      await log({
        module: "ROTINA",
        action: "DAY_CLOSE",
        title: `Ciclo diário automático executado`,
        description: d?.archived
          ? `${d.archived} tarefa(s) arquivada(s) e resetadas para pendente.`
          : undefined,
      });
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      if (d?.archived > 0) {
        toast.success(
          `Dia anterior fechado: ${d.archived} tarefa(s) arquivada(s) no histórico.`
        );
      }
    },
  });

  useEffect(() => {
    if (!data) return;
    const needsClose =
      !lastClosedDay || isBefore(lastClosedDay, today);
    if (needsClose && !closeDay.isPending) {
      closeDay.mutate(lastClosedDay ?? undefined);
    }
  }, [data]);

  const create = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/rotina", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle }),
      });
      if (!res.ok) throw new Error("Falha ao criar");
      return res.json();
    },
    onSuccess: async (d) => {
      await log({
        module: "ROTINA",
        action: "CREATE",
        entityId: d.task?.id,
        entityType: "ROUTINE_TASK",
        title: `Tarefa criada: "${d.task?.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      setNewTitle("");
      toast.success("Tarefa adicionada à rotina.");
      setFilter("PENDENTES");
    },
  });

  const manualClose = useMutation({
    mutationFn: async () => closeDay.mutateAsync(),
    onSuccess: async (d) => {
      if (d?.alreadyClosed) {
        toast.info("O dia de hoje já foi fechado.");
        return;
      }
      toast.success(
        `Dia fechado: ${d?.archived ?? 0} tarefa(s) arquivada(s) e resetadas.`
      );
    },
  });

  // filter buckets
  const pendentes = tasks.filter((t) => t.status === "PENDENTE");
  const puladas = tasks.filter((t) => t.status === "PULADA");
  const concluidas = tasks.filter((t) => t.status === "CONCLUIDA");

  const current =
    filter === "PENDENTES"
      ? pendentes
      : filter === "PULADAS"
      ? puladas
      : filter === "CONCLUIDAS"
      ? concluidas
      : tasks;

  const total = tasks.length;
  const donePct = total > 0 ? Math.round((concluidas.length / total) * 100) : 0;

  // DnD reorder handler — only fires when filter === "PENDENTES" (the list
  // is wrapped in DndContext + SortableContext only in that tab).
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = pendentes.findIndex((t) => t.id === active.id);
    const newIndex = pendentes.findIndex((t) => t.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(pendentes, oldIndex, newIndex);
    // Renumber pendentes 0..N-1 in their new visual order.
    const items = reordered.map((t, i) => ({ id: t.id, order: i }));

    // Optimistic update — patch the order field of affected pendentes in the
    // cache so the list instantly reflects the new order. Other tasks are
    // untouched; the server's response will reconcile any drift.
    qc.setQueryData<RotinaData>(["rotina"], (old) => {
      if (!old) return old;
      const orderMap = new Map(items.map((it) => [it.id, it.order]));
      const newTasks = old.tasks.map((t) =>
        orderMap.has(t.id) ? { ...t, order: orderMap.get(t.id)! } : t
      );
      newTasks.sort((a, b) => a.order - b.order);
      return { ...old, tasks: newTasks };
    });

    reorder.mutate(items);
  };

  return (
    <div className="space-y-5">
      {/* HEADER + STATS */}
      <NeonCard accent="green" className="p-5">
        <NeonHeader
          title="Rotina"
          accent="green"
          subtitle="Núcleo de produtividade · tarefas diárias com máquina de estados"
          icon={<Icon name="Repeat" size={20} />}
          right={
            <div className="flex items-center gap-2">
              <div className="hidden text-right sm:block">
                <div className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
                  Último fechamento
                </div>
                <div className="font-mono text-xs text-[#2bff88]">
                  {lastClosedDay ?? "—"}
                </div>
              </div>
              <Button
                onClick={() => manualClose.mutate()}
                disabled={manualClose.isPending}
                className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/10 text-[#ff3b5c] hover:bg-[#ff3b5c]/20"
                title="Fecha o dia: arquiva tudo no histórico e reseta para pendente"
              >
                <Icon name="Power" size={14} className="mr-1.5" />
                {manualClose.isPending ? "Fechando..." : "Fechar dia"}
              </Button>
            </div>
          }
        />

        {/* progress bar */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            <span>Progresso do dia</span>
            <span className="font-mono text-[#2bff88]">{donePct}%</span>
          </div>
          <div className="relative h-2.5 overflow-hidden rounded-full border border-border/40 bg-card/40">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${donePct}%` }}
              transition={{ duration: 0.5 }}
              className="h-full rounded-full"
              style={{
                background: "linear-gradient(90deg, #2bff88, #22e5ff)",
                boxShadow: "0 0 12px rgba(43,255,136,0.6)",
              }}
            />
          </div>
        </div>

        {/* stat chips */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <StatChip
            label="Pendentes"
            value={pendentes.length}
            hex="#5a8fd8"
            icon="Clock"
          />
          <StatChip
            label="Concluídas"
            value={concluidas.length}
            hex="#2bff88"
            icon="CheckCircle2"
          />
          <StatChip
            label="Puladas"
            value={puladas.length}
            hex="#ff3b5c"
            icon="SkipForward"
          />
          <StatChip
            label="Total"
            value={total}
            hex="#b14dff"
            icon="ListChecks"
          />
        </div>
      </NeonCard>

      {/* ADD TASK */}
      <NeonCard accent="green" className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTitle.trim()) create.mutate();
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Icon
              name="Plus"
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#2bff88]"
            />
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nova tarefa diária..."
              className="border-[#2bff88]/30 bg-card/60 pl-9 focus-visible:border-[#2bff88]/60"
            />
          </div>
          <Button
            type="submit"
            disabled={create.isPending || !newTitle.trim()}
            className="border border-[#2bff88]/50 bg-[#2bff88]/15 text-[#2bff88] hover:bg-[#2bff88]/25"
          >
            <Icon name="Plus" size={14} className="mr-1.5" />
            Adicionar
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <AiBulkInsert
            module="ROTINA"
            accentHex="#2bff88"
            endpoint="/api/rotina/ai-bulk"
            invalidateKeys={[["rotina"], ["logs"]]}
            triggerLabel="Inserção em massa IA"
          />
          <span className="text-[10px] text-muted-foreground">
            💡 Cole um bloco de texto e a IA extrai tarefas, tags e notas automaticamente. Botão direito sobre um item abre o menu de contexto.
          </span>
        </div>
      </NeonCard>

      {/* TABS + LIST */}
      <NeonCard accent="green" className="p-5">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList className="grid w-full grid-cols-4 bg-card/40">
            <TabsTrigger
              value="PENDENTES"
              className="data-[state=active]:bg-[#5a8fd8]/20 data-[state=active]:text-[#7fa8e8]"
            >
              <Icon name="Clock" size={12} className="mr-1" />
              Pendentes
              <Badge>{pendentes.length}</Badge>
            </TabsTrigger>
            <TabsTrigger
              value="PULADAS"
              className="data-[state=active]:bg-[#ff3b5c]/20 data-[state=active]:text-[#ff3b5c]"
            >
              <Icon name="SkipForward" size={12} className="mr-1" />
              Puladas
              <Badge>{puladas.length}</Badge>
            </TabsTrigger>
            <TabsTrigger
              value="CONCLUIDAS"
              className="data-[state=active]:bg-[#2bff88]/20 data-[state=active]:text-[#2bff88]"
            >
              <Icon name="CheckCircle2" size={12} className="mr-1" />
              Concluídas
              <Badge>{concluidas.length}</Badge>
            </TabsTrigger>
            <TabsTrigger
              value="TODAS"
              className="data-[state=active]:bg-[#b14dff]/20 data-[state=active]:text-[#b14dff]"
            >
              <Icon name="List" size={12} className="mr-1" />
              Todas
              <Badge>{total}</Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value={filter} className="mt-4">
            {filter === "PENDENTES" && (
              <div className="mb-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Icon name="GripVertical" size={11} />
                <span>Arraste para reordenar · prioridade do dia</span>
              </div>
            )}
            <div className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
              {isLoading && (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 animate-pulse rounded-xl border border-border/30 bg-card/30"
                    />
                  ))}
                </div>
              )}
              {!isLoading && current.length === 0 && (
                <EmptyState filter={filter} />
              )}
              {filter === "PENDENTES" && !isLoading && current.length > 0 ? (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={current.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <AnimatePresence mode="popLayout">
                      {current.map((t) => (
                        <TaskItem key={t.id} task={t} filter={filter} sortable />
                      ))}
                    </AnimatePresence>
                  </SortableContext>
                </DndContext>
              ) : (
                <AnimatePresence mode="popLayout">
                  {current.map((t) => (
                    <TaskItem key={t.id} task={t} filter={filter} />
                  ))}
                </AnimatePresence>
              )}
            </div>
          </TabsContent>
        </Tabs>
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
    <div
      className="rounded-lg border bg-card/30 p-2.5"
      style={{ borderColor: `${hex}33` }}
    >
      <div className="flex items-center gap-1.5">
        <Icon name={icon} size={12} style={{ color: hex }} />
        <span className="text-[9px] uppercase tracking-[0.15em] text-muted-foreground">
          {label}
        </span>
      </div>
      <div
        className="mt-1 font-display text-xl font-bold"
        style={{ color: hex }}
      >
        {value}
      </div>
    </div>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1.5 rounded-full bg-border/40 px-1.5 py-0.5 text-[9px] font-mono leading-none">
      {children}
    </span>
  );
}

function EmptyState({ filter }: { filter: Filter }) {
  const map: Record<Filter, { hex: string; icon: string; text: string }> = {
    PENDENTES: {
      hex: "#5a8fd8",
      icon: "Clock",
      text: "Nenhuma tarefa pendente. Adicione uma acima.",
    },
    PULADAS: {
      hex: "#ff3b5c",
      icon: "SkipForward",
      text: "Nenhuma tarefa pulada. Itens pulados aparecem aqui.",
    },
    CONCLUIDAS: {
      hex: "#2bff88",
      icon: "CheckCircle2",
      text: "Nenhuma tarefa concluída ainda. Bora pra cima!",
    },
    TODAS: {
      hex: "#b14dff",
      icon: "List",
      text: "Sua rotina está vazia. Adicione a primeira tarefa.",
    },
  };
  const m = map[filter];
  return (
    <div
      className="empty-state-container rounded-lg border border-dashed"
      style={{ "--card-accent": m.hex, borderColor: `${m.hex}40` } as React.CSSProperties}
    >
      <Icon
        name={m.icon}
        size={32}
        className="empty-icon mx-auto mb-2"
        style={{ color: m.hex }}
      />
      <p className="empty-text glitch-empty text-sm" style={{ color: m.hex }}>
        {m.text}
      </p>
    </div>
  );
}
