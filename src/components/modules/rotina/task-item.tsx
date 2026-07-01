"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { GripVertical } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Icon } from "@/components/cyber/icon";
import { StatusOrb } from "@/components/cyber/status-orb";
import { StandardContextMenu } from "@/components/cyber/standard-context-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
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
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";
import { cn } from "@/lib/utils";

export type RoutineStatus = "PENDENTE" | "CONCLUIDA" | "PULADA";

export interface RoutineTaskT {
  id: string;
  title: string;
  notes: string | null;
  status: string;
  tags: string | null;
  order: number;
  createdAt: string;
}

type Filter = "PENDENTES" | "PULADAS" | "CONCLUIDAS" | "TODAS";

interface TaskItemProps {
  task: RoutineTaskT;
  filter: Filter;
  /** When true, the item becomes a dnd-kit sortable (renders grip handle + applies transform). */
  sortable?: boolean;
}

/**
 * Public entrypoint. Splits into a sortable-aware wrapper and the plain content
 * so we can call `useSortable` only when actually inside a SortableContext.
 */
export function TaskItem({ task, filter, sortable = false }: TaskItemProps) {
  if (!sortable) return <TaskItemContent task={task} filter={filter} />;
  return <SortableTaskItem task={task} filter={filter} />;
}

/** Wrapper that wires up dnd-kit and forwards the state to TaskItemContent. */
function SortableTaskItem({ task, filter }: { task: RoutineTaskT; filter: Filter }) {
  const sortable = useSortable({ id: task.id });
  return (
    <TaskItemContent
      task={task}
      filter={filter}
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

interface TaskItemContentProps {
  task: RoutineTaskT;
  filter: Filter;
  dnd?: DndState;
}

function TaskItemContent({ task, filter, dnd }: TaskItemContentProps) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editNotes, setEditNotes] = useState(task.notes ?? "");

  const status = task.status as RoutineStatus;

  const setStatus = useMutation({
    mutationFn: async (next: RoutineStatus) => {
      const res = await fetch(`/api/rotina/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error("Falha ao atualizar status");
      return res.json();
    },
    onSuccess: async (_d, next) => {
      await log({
        module: "ROTINA",
        action: "STATUS_CHANGE",
        entityId: task.id,
        entityType: "ROUTINE_TASK",
        title: `"${task.title}" → ${next}`,
        description: `Status alterado de ${status} para ${next}`,
        meta: { from: status, to: next },
      });
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: () => toast.error("Não foi possível alterar o status."),
  });

  const remove = useMutation({
    mutationFn: async () => {
      await fetch(`/api/rotina/${task.id}`, { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "ROTINA",
        action: "DELETE",
        entityId: task.id,
        entityType: "ROUTINE_TASK",
        title: `Tarefa removida: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Tarefa removida.");
    },
  });

  const move = useMutation({
    mutationFn: async (target: "PRAZO" | "FLEXIVEL") => {
      const res = await fetch(`/api/rotina/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ move: target }),
      });
      if (!res.ok) throw new Error("Falha ao mover tarefa");
      return res.json();
    },
    onSuccess: async (_d, target) => {
      await log({
        module: "ROTINA",
        action: "MOVE",
        entityId: task.id,
        entityType: "ROUTINE_TASK",
        title: `"${task.title}" movida para ${target === "PRAZO" ? "Tarefas com Prazo" : "Tarefas Flexíveis"}`,
        meta: { from: "ROTINA", to: target },
      });
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success(
        target === "PRAZO"
          ? "Tarefa movida para Tarefas com Prazo (prazo: 2 dias)."
          : "Tarefa movida para Tarefas Flexíveis."
      );
    },
    onError: () => toast.error("Não foi possível mover a tarefa."),
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/rotina/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle, notes: editNotes }),
      });
      if (!res.ok) throw new Error("Falha ao editar");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "ROTINA",
        action: "UPDATE",
        entityId: task.id,
        entityType: "ROUTINE_TASK",
        title: `Tarefa editada: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["rotina"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Tarefa atualizada.");
      setEditing(false);
    },
  });

  const isConcluida = status === "CONCLUIDA";
  const isPulada = status === "PULADA";
  const isPendente = status === "PENDENTE";

  const accentHex = isConcluida ? "#2bff88" : isPulada ? "#ff3b5c" : "#5a8fd8";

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
        ownerModule="ROTINA"
        ownerEntityId={task.id}
        accentHex={accentHex}
        onEdit={() => {
          setEditTitle(task.title);
          setEditNotes(task.notes ?? "");
          setEditing(true);
        }}
        onDelete={() => remove.mutate()}
        extraItems={
          <>
            <ContextMenuSeparator className="bg-border/50" />
            <ContextMenuItem
              onClick={() => move.mutate("PRAZO")}
              className="text-[#ffb627] focus:bg-[#ffb627]/10 focus:text-[#ffb627]"
            >
              <Icon name="CalendarClock" size={14} className="mr-2" />
              Mover para Tarefas com Prazo
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => move.mutate("FLEXIVEL")}
              className="text-[#b14dff] focus:bg-[#b14dff]/10 focus:text-[#b14dff]"
            >
              <Icon name="Shuffle" size={14} className="mr-2" />
              Mover para Tarefas Flexíveis
            </ContextMenuItem>
            <ContextMenuSeparator className="bg-border/50" />
            {isPendente && (
              <>
                <ContextMenuItem
                  onClick={() => setStatus.mutate("CONCLUIDA")}
                  className="text-[#2bff88] focus:bg-[#2bff88]/10 focus:text-[#2bff88]"
                >
                  <Icon name="Check" size={14} className="mr-2" />
                  Marcar concluída
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() => setStatus.mutate("PULADA")}
                  className="text-[#ff3b5c] focus:bg-[#ff3b5c]/10 focus:text-[#ff3b5c]"
                >
                  <Icon name="X" size={14} className="mr-2" />
                  Pular
                </ContextMenuItem>
              </>
            )}
            {(isConcluida || isPulada) && (
              <ContextMenuItem
                onClick={() => setStatus.mutate("PENDENTE")}
                className="text-[#22e5ff] focus:bg-[#22e5ff]/10 focus:text-[#22e5ff]"
              >
                <Icon name="RotateCcw" size={14} className="mr-2" />
                Reverter para pendente
              </ContextMenuItem>
            )}
          </>
        }
      >
        <motion.div
          ref={dnd?.setNodeRef}
          layout
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -10 }}
          className={cn(
            "neon-card-hover group relative flex items-center gap-3 rounded-xl border bg-card/30 p-3",
            isConcluida && "border-[#2bff88]/30",
            isPulada && "border-[#ff3b5c]/30",
            isPendente && "border-border/40",
            dnd?.isDragging && "z-50 border-[#22e5ff]/60 shadow-[0_0_24px_rgba(34,229,255,0.35)]"
          )}
          style={{
            "--card-accent": accentHex,
            boxShadow: isPendente ? undefined : `0 0 16px ${accentHex}1a`,
            ...(dndTransform
              ? { transform: dndTransform, transition: dndTransition }
              : {}),
            ...(dnd?.isDragging ? { touchAction: "none" } : {}),
          } as React.CSSProperties}
          {...(dnd?.attributes ?? {})}
        >
            {/* STATE MACHINE ORBS */}
            <div className="flex shrink-0 flex-col items-center gap-1">
              {isPendente && (
                <>
                  {/* green orb on top -> CONCLUIDA */}
                  <StatusOrb
                    state="pendente"
                    size="md"
                    title="Marcar como concluída"
                    onClick={() => setStatus.mutate("CONCLUIDA")}
                  />
                  {/* red orb below -> PULADA */}
                  <StatusOrb
                    state="pendente"
                    size="md"
                    title="Pular tarefa"
                    onClick={() => setStatus.mutate("PULADA")}
                  />
                </>
              )}
              {isConcluida && (
                <StatusOrb
                  state="concluida"
                  size="md"
                  pulse
                  title="Reverter para pendente"
                  onClick={() => setStatus.mutate("PENDENTE")}
                />
              )}
              {isPulada && (
                <StatusOrb
                  state="pulada"
                  size="md"
                  pulse
                  title="Reverter para pendente"
                  onClick={() => setStatus.mutate("PENDENTE")}
                />
              )}
            </div>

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

            {/* CONTENT */}
            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  "text-sm font-medium",
                  isConcluida && "text-[#2bff88] line-through/0",
                  isPulada && "text-[#ff3b5c] line-through",
                  isPendente && "text-foreground"
                )}
                style={{
                  textDecorationColor: accentHex,
                }}
              >
                {task.title}
              </div>
              {task.notes && (
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {task.notes}
                </div>
              )}
              {task.tags && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {task.tags.split(",").map((t) => (
                    <span
                      key={t}
                      className="rounded border border-[#b14dff]/30 bg-[#b14dff]/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[#b14dff]"
                    >
                      {t.trim()}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* STATUS BADGE */}
            <span
              className="hidden shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.15em] sm:inline"
              style={{
                borderColor: `${accentHex}55`,
                color: accentHex,
                background: `${accentHex}12`,
              }}
            >
              {status}
            </span>

            {/* ACTIONS */}
            <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <CyberTooltip label="Editar" shortcut="E" accent="cyan" side="left">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-[#22e5ff]"
                  onClick={() => {
                    setEditTitle(task.title);
                    setEditNotes(task.notes ?? "");
                    setEditing(true);
                  }}
                  aria-label="Editar tarefa"
                >
                  <Icon name="Pencil" size={14} />
                </Button>
              </CyberTooltip>
              <CyberTooltip label="Excluir" shortcut="⌫" accent="red" side="left">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-[#ff3b5c]"
                  onClick={() => remove.mutate()}
                  aria-label="Excluir tarefa"
                >
                  <Icon name="Trash2" size={14} />
                </Button>
              </CyberTooltip>
            </div>
          </motion.div>
      </StandardContextMenu>

      {/* EDIT DIALOG */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="border-[#2bff88]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#2bff88]">
              Editar tarefa
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Título
              </label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="bg-card/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Notas
              </label>
              <Textarea
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                rows={3}
                className="resize-none bg-card/60"
              />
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
              disabled={saveEdit.isPending || !editTitle.trim()}
              className="border border-[#2bff88]/50 bg-[#2bff88]/15 text-[#2bff88] hover:bg-[#2bff88]/25"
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
