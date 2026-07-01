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
import { Textarea } from "@/components/ui/textarea";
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
import { diffDaysFromNow } from "@/lib/date";
import { cn } from "@/lib/utils";

export interface DeadlineTaskT {
  id: string;
  title: string;
  notes: string | null;
  status: string;
  dueDate: string;
  originModule: string | null;
  tags: string | null;
  completedAt: string | null;
  order: number;
  createdAt: string;
}

interface Props {
  task: DeadlineTaskT;
  /** When true, the item becomes a dnd-kit sortable (renders grip handle + applies transform). */
  sortable?: boolean;
}

/**
 * Public entrypoint. Splits into a sortable-aware wrapper and the plain content
 * so we can call `useSortable` only when actually inside a SortableContext.
 */
export function PrazoTaskItem({ task, sortable = false }: Props) {
  if (!sortable) return <PrazoTaskItemContent task={task} />;
  return <SortablePrazoTaskItem task={task} />;
}

/** Wrapper that wires up dnd-kit and forwards the state to PrazoTaskItemContent. */
function SortablePrazoTaskItem({ task }: { task: DeadlineTaskT }) {
  const sortable = useSortable({ id: task.id });
  return (
    <PrazoTaskItemContent
      task={task}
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
  task: DeadlineTaskT;
  dnd?: DndState;
}

function PrazoTaskItemContent({ task, dnd }: ContentProps) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editNotes, setEditNotes] = useState(task.notes ?? "");
  const [editDue, setEditDue] = useState(task.dueDate.slice(0, 10));

  const isConcluida = task.status === "CONCLUIDA";
  const due = new Date(task.dueDate);
  const isOverdue = !isConcluida && due.getTime() < Date.now();
  const daysLate = isOverdue ? diffDaysFromNow(due) : 0;
  const daysUntil = Math.abs(diffDaysFromNow(due));

  const accentHex = isConcluida ? "#2bff88" : isOverdue ? "#ff3b5c" : "#ffb627";

  const setStatus = useMutation({
    mutationFn: async (next: "PENDENTE" | "CONCLUIDA") => {
      const res = await fetch(`/api/prazo/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async (_d, next) => {
      await log({
        module: "PRAZO",
        action: "STATUS_CHANGE",
        entityId: task.id,
        entityType: "DEADLINE_TASK",
        title: `"${task.title}" → ${next}`,
        meta: { from: task.status, to: next },
      });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      await fetch(`/api/prazo/${task.id}`, { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "PRAZO",
        action: "DELETE",
        entityId: task.id,
        entityType: "DEADLINE_TASK",
        title: `Tarefa removida: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Tarefa removida.");
    },
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/prazo/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          notes: editNotes,
          dueDate: editDue,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "PRAZO",
        action: "UPDATE",
        entityId: task.id,
        entityType: "DEADLINE_TASK",
        title: `Tarefa editada: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["prazo"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Tarefa atualizada.");
      setEditing(false);
    },
  });

  const openEdit = () => {
    setEditTitle(task.title);
    setEditNotes(task.notes ?? "");
    setEditDue(task.dueDate.slice(0, 10));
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
        ownerModule="PRAZO"
        ownerEntityId={task.id}
        accentHex={accentHex}
        onEdit={openEdit}
        onDelete={() => remove.mutate()}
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
            dnd?.isDragging &&
              "z-50 border-[#ffb627]/60 shadow-[0_0_24px_rgba(255,182,39,0.35)]"
          )}
          style={{
            "--card-accent": accentHex,
            borderColor: `${accentHex}40`,
            boxShadow: isOverdue ? `0 0 16px ${accentHex}22` : undefined,
            ...(dndTransform
              ? { transform: dndTransform, transition: dndTransition }
              : {}),
            ...(dnd?.isDragging ? { touchAction: "none" } : {}),
          } as React.CSSProperties}
          {...(dnd?.attributes ?? {})}
        >
          {/* status orb */}
          <button
            onClick={() => setStatus.mutate(isConcluida ? "PENDENTE" : "CONCLUIDA")}
            title={isConcluida ? "Reverter para pendente" : "Marcar concluída"}
            aria-label={
              isConcluida
                ? "Reverter tarefa para pendente"
                : "Marcar tarefa como concluída"
            }
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-all hover:scale-110",
              isConcluida
                ? "border-[#2bff88] bg-[#2bff88]"
                : "border-[#ffb627]/60 bg-transparent hover:border-[#2bff88]"
            )}
            style={{
              boxShadow: isConcluida ? "0 0 12px rgba(43,255,136,0.6)" : undefined,
            }}
          >
            {isConcluida && (
              <Icon name="Check" size={14} className="text-[#0a0a14]" strokeWidth={3} />
            )}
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
                "text-sm font-medium",
                isConcluida && "text-[#2bff88] line-through",
                !isConcluida && "text-foreground"
              )}
            >
              {task.title}
              {task.originModule === "ROTINA" && (
                <span className="ml-2 rounded border border-[#2bff88]/40 bg-[#2bff88]/10 px-1.5 py-0.5 align-middle text-[8px] uppercase tracking-wider text-[#2bff88]">
                  da Rotina
                </span>
              )}
            </div>
            {task.notes && (
              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                {task.notes}
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
              <span
                className={cn(
                  "flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono",
                  isOverdue && "border-[#ff3b5c]/50 text-[#ff3b5c]",
                  !isOverdue && !isConcluida && "border-[#ffb627]/40 text-[#ffb627]",
                  isConcluida && "border-[#2bff88]/40 text-[#2bff88]"
                )}
              >
                <Icon name="CalendarClock" size={10} />
                {due.toLocaleDateString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "2-digit",
                })}
              </span>
              {/* LATE COUNTER — spec 3.3 */}
              {isOverdue && (
                <motion.span
                  initial={{ scale: 0.8 }}
                  animate={{ scale: 1 }}
                  className="flex items-center gap-1 rounded-full border border-[#ff3b5c]/60 bg-[#ff3b5c]/15 px-2 py-0.5 font-mono font-bold text-[#ff3b5c] animate-pulse-glow"
                >
                  <Icon name="AlertTriangle" size={10} />
                  {daysLate} {daysLate === 1 ? "dia" : "dias"} em atraso
                </motion.span>
              )}
              {!isOverdue && !isConcluida && daysUntil <= 3 && (
                <span className="flex items-center gap-1 rounded-full border border-[#ffb627]/40 bg-[#ffb627]/10 px-2 py-0.5 font-mono text-[#ffb627]">
                  <Icon name="Clock" size={10} />
                  em {daysUntil} {daysUntil === 1 ? "dia" : "dias"}
                </span>
              )}
              {task.tags?.split(",").map((t) => (
                <span
                  key={t}
                  className="rounded border border-[#b14dff]/30 bg-[#b14dff]/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[#b14dff]"
                >
                  {t.trim()}
                </span>
              ))}
            </div>
          </div>

          {/* actions */}
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#22e5ff]"
              onClick={openEdit}
              aria-label="Editar tarefa"
            >
              <Icon name="Pencil" size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#ff3b5c]"
              onClick={() => remove.mutate()}
              aria-label="Excluir tarefa"
            >
              <Icon name="Trash2" size={14} />
            </Button>
          </div>
        </motion.div>
      </StandardContextMenu>

      {/* edit dialog */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="border-[#ffb627]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#ffb627]">
              Editar tarefa com prazo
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
                Prazo
              </label>
              <Input
                type="date"
                value={editDue}
                onChange={(e) => setEditDue(e.target.value)}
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
            <Button variant="ghost" onClick={() => setEditing(false)} className="text-muted-foreground">
              Cancelar
            </Button>
            <Button
              onClick={() => saveEdit.mutate()}
              disabled={saveEdit.isPending || !editTitle.trim()}
              className="border border-[#ffb627]/50 bg-[#ffb627]/15 text-[#ffb627] hover:bg-[#ffb627]/25"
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
