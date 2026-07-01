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
import { ContextMenuItem } from "@/components/ui/context-menu";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLog } from "@/hooks/use-log";
import { diffDaysFromNow } from "@/lib/date";
import { cn } from "@/lib/utils";

/**
 * Type definition for a FatherhoodActivity as returned by the API.
 * Mirrors the `FatherhoodActivity` Prisma model.
 */
export interface FatherhoodActivityT {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  ageMinMonths: number | null;
  ageMaxMonths: number | null;
  doneAt: string | null;
  order: number;
  createdAt: string;
}

/** Category metadata: hex color, lucide icon, pt-BR label. */
export const CATEGORY_META: Record<
  string,
  { hex: string; icon: string; label: string }
> = {
  motor: { hex: "#2bff88", icon: "Footprints", label: "Motor" },
  cognitive: { hex: "#22e5ff", icon: "Brain", label: "Cognitivo" },
  emotional: { hex: "#ff2d95", icon: "Heart", label: "Emocional" },
  creative: { hex: "#b14dff", icon: "Palette", label: "Criativo" },
};

/** Paternidade module accent (amber). */
const AMBER_HEX = "#ffb627";

interface Props {
  activity: FatherhoodActivityT;
  /** Current age of the child in months — used to flag age-appropriate activities. */
  childTotalMonths: number | null;
  /** When true, the item becomes a dnd-kit sortable (renders grip handle + applies transform). */
  sortable?: boolean;
}

/**
 * Public entrypoint. Splits into a sortable-aware wrapper and the plain content
 * so we can call `useSortable` only when actually inside a SortableContext.
 */
export function ActivityItem({ activity, childTotalMonths, sortable = false }: Props) {
  if (!sortable)
    return (
      <ActivityItemContent
        activity={activity}
        childTotalMonths={childTotalMonths}
      />
    );
  return (
    <SortableActivityItem
      activity={activity}
      childTotalMonths={childTotalMonths}
    />
  );
}

/** Wrapper that wires up dnd-kit and forwards the state to ActivityItemContent. */
function SortableActivityItem({
  activity,
  childTotalMonths,
}: {
  activity: FatherhoodActivityT;
  childTotalMonths: number | null;
}) {
  const sortable = useSortable({ id: activity.id });
  return (
    <ActivityItemContent
      activity={activity}
      childTotalMonths={childTotalMonths}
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
  activity: FatherhoodActivityT;
  childTotalMonths: number | null;
  dnd?: DndState;
}

function ActivityItemContent({ activity, childTotalMonths, dnd }: ContentProps) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(activity.title);
  const [editDesc, setEditDesc] = useState(activity.description ?? "");
  const [editCat, setEditCat] = useState(activity.category ?? "");
  const [editMin, setEditMin] = useState(
    activity.ageMinMonths != null ? String(activity.ageMinMonths) : ""
  );
  const [editMax, setEditMax] = useState(
    activity.ageMaxMonths != null ? String(activity.ageMaxMonths) : ""
  );

  const isDone = !!activity.doneAt;
  const cat = activity.category ? CATEGORY_META[activity.category] : null;
  // amber for pending (or category color when one is set), green for done —
  // keeps the row visually grouped under the Paternidade accent while
  // signalling state at a glance.
  const accentHex = isDone ? "#2bff88" : cat?.hex ?? AMBER_HEX;

  // Age appropriateness vs. current child age (null when child age is unknown
  // or when the activity has no age range).
  const ageMatch = (() => {
    if (childTotalMonths == null) return null;
    if (activity.ageMinMonths == null && activity.ageMaxMonths == null) return null;
    const min = activity.ageMinMonths ?? 0;
    const max = activity.ageMaxMonths ?? 999;
    if (childTotalMonths < min) return "future";
    if (childTotalMonths > max) return "past";
    return "now";
  })();

  // Human-readable age range text, e.g. "6-12 meses" / "12+ meses" / "0-6 meses".
  const ageRangeText = (() => {
    if (activity.ageMinMonths == null && activity.ageMaxMonths == null) return null;
    const min = activity.ageMinMonths;
    const max = activity.ageMaxMonths;
    if (min != null && max != null) return `${min}-${max} meses`;
    if (min != null) return `${min}+ meses`;
    if (max != null) return `0-${max} meses`;
    return null;
  })();

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["paternidade"] });
    qc.invalidateQueries({ queryKey: ["logs"] });
  };

  const toggleDone = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/paternidade/${activity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: isDone ? "undone" : "done" }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "PATERNIDADE",
        action: isDone ? "UNDONE" : "DONE",
        entityId: activity.id,
        entityType: "FATHERHOOD_ACTIVITY",
        title: isDone
          ? `Atividade reaberta: "${activity.title}"`
          : `Atividade concluída: "${activity.title}"`,
      });
      invalidateAll();
      toast.success(isDone ? "Atividade reaberta." : "Atividade concluída! 🎉");
    },
    onError: () => toast.error("Não foi possível atualizar a atividade."),
  });

  const remove = useMutation({
    mutationFn: async () => {
      await fetch(`/api/paternidade/${activity.id}`, { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "PATERNIDADE",
        action: "DELETE",
        entityId: activity.id,
        entityType: "FATHERHOOD_ACTIVITY",
        title: `Atividade removida: "${activity.title}"`,
      });
      invalidateAll();
      toast.success("Atividade removida.");
    },
    onError: () => toast.error("Não foi possível excluir a atividade."),
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/paternidade/${activity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          description: editDesc,
          category: editCat || null,
          ageMinMonths: editMin ? Number(editMin) : null,
          ageMaxMonths: editMax ? Number(editMax) : null,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "PATERNIDADE",
        action: "UPDATE",
        entityId: activity.id,
        entityType: "FATHERHOOD_ACTIVITY",
        title: `Atividade editada: "${activity.title}"`,
      });
      invalidateAll();
      toast.success("Atividade atualizada.");
      setEditing(false);
    },
    onError: () => toast.error("Não foi possível salvar."),
  });

  const openEdit = () => {
    setEditTitle(activity.title);
    setEditDesc(activity.description ?? "");
    setEditCat(activity.category ?? "");
    setEditMin(activity.ageMinMonths != null ? String(activity.ageMinMonths) : "");
    setEditMax(activity.ageMaxMonths != null ? String(activity.ageMaxMonths) : "");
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
        ownerModule="PATERNIDADE"
        ownerEntityId={activity.id}
        accentHex={accentHex}
        onEdit={openEdit}
        onDelete={() => remove.mutate()}
        extraItems={
          <ContextMenuItem
            onClick={() => toggleDone.mutate()}
            className={
              isDone
                ? "text-[#ffb627] focus:bg-[#ffb627]/10 focus:text-[#ffb627]"
                : "text-[#2bff88] focus:bg-[#2bff88]/10 focus:text-[#2bff88]"
            }
          >
            <Icon name={isDone ? "RotateCcw" : "Check"} size={14} className="mr-2" />
            {isDone ? "Desfazer (reabrir)" : "Marcar como feita"}
          </ContextMenuItem>
        }
      >
        <motion.div
          ref={dnd?.setNodeRef}
          layout
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -10 }}
          transition={{ duration: 0.18 }}
          className={cn(
            "neon-card-hover group relative flex items-start gap-3 rounded-xl border bg-card/30 p-3",
            dnd?.isDragging &&
              "z-50 border-[#ffb627]/60 shadow-[0_0_24px_rgba(255,182,39,0.35)]"
          )}
          style={{
            "--card-accent": accentHex,
            borderColor: `${accentHex}40`,
            boxShadow: isDone ? `0 0 14px ${accentHex}18` : undefined,
            ...(dndTransform
              ? { transform: dndTransform, transition: dndTransition }
              : {}),
            ...(dnd?.isDragging ? { touchAction: "none" } : {}),
          } as React.CSSProperties}
          {...(dnd?.attributes ?? {})}
        >
          {/* status orb: empty amber circle (pending) or filled green check (done) */}
          <button
            onClick={() => toggleDone.mutate()}
            title={isDone ? "Desfazer (reabrir atividade)" : "Marcar como feita"}
            aria-label={isDone ? "Desfazer atividade" : "Marcar atividade como feita"}
            className={cn(
              "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-all hover:scale-110",
              isDone
                ? "border-[#2bff88] bg-[#2bff88]"
                : "border-[#ffb627]/60 bg-transparent hover:border-[#ffb627]"
            )}
            style={{
              boxShadow: isDone ? "0 0 12px rgba(43,255,136,0.5)" : undefined,
            }}
          >
            {isDone && (
              <Icon name="Check" size={14} className="text-[#0a0a14]" strokeWidth={3} />
            )}
            {!isDone && cat && <Icon name={cat.icon} size={13} style={{ color: cat.hex }} />}
          </button>

          {/* DRAG GRIP HANDLE — only when sortable */}
          {dnd && (
            <button
              type="button"
              aria-label="Arraste para reordenar"
              className="mt-0.5 shrink-0 cursor-grab text-muted-foreground/40 outline-none active:cursor-grabbing group-hover:text-muted-foreground"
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
                isDone && "text-[#2bff88] line-through"
              )}
            >
              {activity.title}
            </div>
            {activity.description && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                {activity.description}
              </div>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
              {cat && (
                <span
                  className="flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono"
                  style={{
                    borderColor: `${cat.hex}50`,
                    color: cat.hex,
                    background: `${cat.hex}10`,
                  }}
                >
                  <Icon name={cat.icon} size={10} />
                  {cat.label}
                </span>
              )}
              {ageRangeText && (
                <span className="flex items-center gap-1 rounded-full border border-[#22e5ff]/30 bg-[#22e5ff]/10 px-2 py-0.5 font-mono text-[#22e5ff]">
                  <Icon name="Baby" size={10} />
                  {ageRangeText}
                </span>
              )}
              {ageMatch === "now" && (
                <span className="flex items-center gap-1 rounded-full border border-[#2bff88]/50 bg-[#2bff88]/15 px-2 py-0.5 font-mono font-bold text-[#2bff88] animate-pulse-glow">
                  <Icon name="Target" size={10} />
                  ideal agora
                </span>
              )}
              {ageMatch === "future" && (
                <span className="flex items-center gap-1 rounded-full border border-[#ffb627]/30 bg-[#ffb627]/10 px-2 py-0.5 font-mono text-[#ffb627]">
                  <Icon name="Clock" size={10} />
                  futuro
                </span>
              )}
              {ageMatch === "past" && (
                <span className="flex items-center gap-1 rounded-full border border-[#b14dff]/30 bg-[#b14dff]/10 px-2 py-0.5 font-mono text-[#b14dff]">
                  <Icon name="History" size={10} />
                  idade avançada
                </span>
              )}
              {isDone && activity.doneAt && (
                <span className="flex items-center gap-1 rounded-full border border-[#2bff88]/30 bg-[#2bff88]/10 px-2 py-0.5 font-mono text-[#2bff88]">
                  <Icon name="CheckCircle2" size={10} />
                  Feito há {diffDaysFromNow(activity.doneAt)}{" "}
                  {diffDaysFromNow(activity.doneAt) === 1 ? "dia" : "dias"}
                </span>
              )}
            </div>
          </div>

          {/* hover actions */}
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#22e5ff]"
              onClick={openEdit}
              aria-label="Editar atividade"
            >
              <Icon name="Pencil" size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#ff3b5c]"
              onClick={() => remove.mutate()}
              aria-label="Excluir atividade"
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
              Editar atividade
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
                className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Categoria
              </label>
              <select
                value={editCat}
                onChange={(e) => setEditCat(e.target.value)}
                className="w-full rounded-md border border-[#ffb627]/30 bg-card/60 px-3 py-2 text-sm outline-none focus:border-[#ffb627]/60"
              >
                <option value="">— sem categoria —</option>
                <option value="motor">Motor</option>
                <option value="cognitive">Cognitivo</option>
                <option value="emotional">Emocional</option>
                <option value="creative">Criativo</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Idade mín. (meses)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={editMin}
                  onChange={(e) => setEditMin(e.target.value)}
                  placeholder="ex: 6"
                  className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Idade máx. (meses)
                </label>
                <Input
                  type="number"
                  min={0}
                  value={editMax}
                  onChange={(e) => setEditMax(e.target.value)}
                  placeholder="ex: 12"
                  className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Descrição / como fazer
              </label>
              <Textarea
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                rows={3}
                placeholder="Detalhe a atividade e o benefício para o desenvolvimento..."
                className="resize-none border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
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
