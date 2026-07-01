"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { StandardContextMenu } from "@/components/cyber/standard-context-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { diffDaysFromNow, formatDate, type DateFormat } from "@/lib/date";
import { useSettingsStore } from "@/store/settings";
import { QuickLinkDisplay } from "@/components/cyber/quick-link-display";
import { cn } from "@/lib/utils";

export interface FlexibleTaskT {
  id: string;
  title: string;
  category: string | null;
  lastCompletedAt: string | null;
  createdAt: string;
}

interface Props {
  task: FlexibleTaskT;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}

/** Category colors map */
const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  entretenimento: { bg: "bg-[#ffb627]/10", text: "text-[#ffb627]", border: "border-[#ffb627]/30" },
  estudo: { bg: "bg-[#22e5ff]/10", text: "text-[#22e5ff]", border: "border-[#22e5ff]/30" },
  treino: { bg: "bg-[#2bff88]/10", text: "text-[#2bff88]", border: "border-[#2bff88]/30" },
  "auto-cuidado": { bg: "bg-[#b14dff]/10", text: "text-[#b14dff]", border: "border-[#b14dff]/30" },
  "jogos cognitivos": { bg: "bg-[#ff6b9d]/10", text: "text-[#ff6b9d]", border: "border-[#ff6b9d]/30" },
  relacionamento: { bg: "bg-[#4d8aff]/10", text: "text-[#4d8aff]", border: "border-[#4d8aff]/30" },
  motivação: { bg: "bg-[#ffb627]/10", text: "text-[#ffb627]", border: "border-[#ffb627]/30" },
  saúde: { bg: "bg-[#2bff88]/10", text: "text-[#2bff88]", border: "border-[#2bff88]/30" },
  organização: { bg: "bg-[#ffb627]/10", text: "text-[#ffb627]", border: "border-[#ffb627]/30" },
  finanças: { bg: "bg-[#ff3b5c]/10", text: "text-[#ff3b5c]", border: "border-[#ff3b5c]/30" },
};

function getCategoryStyle(cat: string | null) {
  if (!cat) return { bg: "bg-[#b14dff]/10", text: "text-[#b14dff]", border: "border-[#b14dff]/30" };
  const lower = cat.toLowerCase().trim();
  return CATEGORY_COLORS[lower] ?? { bg: "bg-[#b14dff]/10", text: "text-[#b14dff]", border: "border-[#b14dff]/30" };
}

export function FlexivelTaskItem({ task, selectionMode, selected, onToggleSelect }: Props) {
  const qc = useQueryClient();
  const { log } = useLog();
  const dateFormat = useSettingsStore((s) => s.dateFormat) as DateFormat ?? "DD/MM/YYYY";
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editCategory, setEditCategory] = useState(task.category ?? "");
  const [editDate, setEditDate] = useState(
    task.lastCompletedAt ? formatDate(task.lastCompletedAt, dateFormat) : ""
  );

  // days since last completion (negative = future date)
  const daysSince = task.lastCompletedAt
    ? diffDaysFromNow(task.lastCompletedAt)
    : null;

  // status
  const neverDone = daysSince === null;
  const isFuture = daysSince != null && daysSince < 0;
  const isStale = daysSince != null && daysSince >= 30;

  const accentHex = isFuture
    ? "#22e5ff"
    : isStale
    ? "#ffb627"
    : neverDone
    ? "#b14dff"
    : "#2bff88";

  const complete = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/flexivel/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete" }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "FLEXIVEL",
        action: "COMPLETE",
        entityId: task.id,
        entityType: "FLEXIBLE_TASK",
        title: `Tarefa concluída: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Conclusão registrada.");
    },
  });

  const reset = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/flexivel/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "FLEXIVEL",
        action: "RESET",
        entityId: task.id,
        entityType: "FLEXIBLE_TASK",
        title: `Conclusão resetada: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
  });

  const remove = useMutation({
    mutationFn: async () => {
      await fetch(`/api/flexivel/${task.id}`, { method: "DELETE" });
    },
    onSuccess: async () => {
      await log({
        module: "FLEXIVEL",
        action: "DELETE",
        entityId: task.id,
        entityType: "FLEXIBLE_TASK",
        title: `Tarefa removida: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Tarefa removida.");
    },
  });

  const saveEdit = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/flexivel/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          category: editCategory,
          lastCompletedAt: editDate.trim() || null,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "FLEXIVEL",
        action: "UPDATE",
        entityId: task.id,
        entityType: "FLEXIBLE_TASK",
        title: `Tarefa editada: "${task.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Tarefa atualizada.");
      setEditing(false);
    },
  });

  const catStyle = getCategoryStyle(task.category);

  return (
    <>
      <StandardContextMenu
        ownerModule="FLEXIVEL"
        ownerEntityId={task.id}
        accentHex={accentHex}
        onEdit={() => {
          setEditTitle(task.title);
          setEditCategory(task.category ?? "");
          setEditDate(task.lastCompletedAt ? formatDate(task.lastCompletedAt, dateFormat) : "");
          setEditing(true);
        }}
        onDelete={() => remove.mutate()}
        extraItems={
          task.lastCompletedAt ? (
            <motion.button
              onClick={() => reset.mutate()}
              className="flex w-full items-center px-2 py-1.5 text-xs text-[#b14dff] focus:bg-[#b14dff]/10 focus:text-[#b14dff]"
            >
              <Icon name="RotateCcw" size={14} className="mr-2" />
              Resetar conclusão
            </motion.button>
          ) : null
        }
      >
        <motion.div
          layout
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -10 }}
          className="neon-card-hover group relative flex items-center gap-3 rounded-xl border bg-card/30 p-3"
          style={{
            "--card-accent": accentHex,
            borderColor: `${accentHex}40`,
            boxShadow: isStale ? `0 0 16px ${accentHex}22` : undefined,
          } as React.CSSProperties}
        >
          {/* SELECTION CHECKBOX */}
          {selectionMode && (
            <button
              onClick={(e) => { e.stopPropagation(); onToggleSelect?.(); }}
              className={cn(
                "grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition-all",
                selected
                  ? "border-[#ff3b5c] bg-[#ff3b5c]/20 text-[#ff3b5c]"
                  : "border-border/60 bg-transparent hover:border-[#ff3b5c]/60"
              )}
            >
              {selected && <Icon name="Check" size={12} strokeWidth={3} />}
            </button>
          )}

          {/* complete orb */}
          <button
            onClick={() => complete.mutate()}
            title="Registrar conclusão agora"
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-all hover:scale-110",
              task.lastCompletedAt
                ? "border-[#2bff88] bg-[#2bff88]/20"
                : "border-[#b14dff]/60 bg-transparent hover:border-[#2bff88]"
            )}
          >
            <Icon
              name="Check"
              size={14}
              strokeWidth={3}
              className={task.lastCompletedAt ? "text-[#2bff88]" : "text-[#b14dff]"}
            />
          </button>

          {/* content */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-foreground">{task.title}</span>
              {/* Category badge (Razão) */}
              {task.category && (
                <span className={cn(
                  "shrink-0 rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-wider font-medium",
                  catStyle.bg,
                  catStyle.text,
                  catStyle.border
                )}>
                  {task.category}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
              {/* Days counter */}
              {neverDone ? (
                <span className="flex items-center gap-1 rounded-full border border-[#b14dff]/40 bg-[#b14dff]/10 px-2 py-0.5 font-mono text-[#b14dff]">
                  <Icon name="Infinite" size={10} />
                  nunca realizado
                </span>
              ) : isFuture ? (
                <span className="flex items-center gap-1 rounded-full border border-[#22e5ff]/40 bg-[#22e5ff]/10 px-2 py-0.5 font-mono font-semibold text-[#22e5ff]">
                  <Icon name="Clock" size={10} />
                  Em {Math.abs(daysSince!)} {Math.abs(daysSince!) === 1 ? "dia" : "dias"}
                </span>
              ) : (
                <span
                  className={cn(
                    "flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono font-semibold",
                    isStale
                      ? "border-[#ffb627]/40 bg-[#ffb627]/10 text-[#ffb627]"
                      : "border-[#2bff88]/40 bg-[#2bff88]/10 text-[#2bff88]"
                  )}
                >
                  <Icon name="Hourglass" size={10} />
                  Há {daysSince} {daysSince === 1 ? "dia" : "dias"}
                </span>
              )}
              {/* Last completed date */}
              {task.lastCompletedAt && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Icon name="Calendar" size={9} />
                  {formatDate(task.lastCompletedAt, dateFormat)}
                </span>
              )}
              {/* Quick links */}
              <QuickLinkDisplay ownerModule="FLEXIVEL" ownerId={task.id} />
            </div>
          </div>

          {/* actions */}
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-[#22e5ff]"
              onClick={() => {
                setEditTitle(task.title);
                setEditCategory(task.category ?? "");
                setEditDate(task.lastCompletedAt ? formatDate(task.lastCompletedAt, dateFormat) : "");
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
        </motion.div>
      </StandardContextMenu>

      {/* edit dialog */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="border-[#b14dff]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-[#b14dff]">
              Editar tarefa flexível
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
                Razão / Categoria
              </label>
              <Input
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                placeholder="ex: entretenimento, estudo, treino..."
                className="bg-card/60"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Última vez realizada ({dateFormat})
              </label>
              <Input
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                placeholder={dateFormat === "DD/MM/YYYY" ? "DD/MM/AAAA" : "MM/DD/YYYY"}
                className="bg-card/60"
              />
              <p className="mt-1 text-[9px] text-muted-foreground">
                Deixe vazio para &quot;nunca realizado&quot;. Use o formato {dateFormat}.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(false)} className="text-muted-foreground">
              Cancelar
            </Button>
            <Button
              onClick={() => saveEdit.mutate()}
              disabled={saveEdit.isPending || !editTitle.trim()}
              className="border border-[#b14dff]/50 bg-[#b14dff]/15 text-[#b14dff] hover:bg-[#b14dff]/25"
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
