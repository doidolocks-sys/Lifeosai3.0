"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AiBulkInsert } from "@/components/cyber/ai-bulk-insert";
import { FlexivelTaskItem, type FlexibleTaskT } from "./task-item";
import { useLog } from "@/hooks/use-log";
import { toast } from "sonner";
import { diffDaysFromNow, formatDate, type DateFormat } from "@/lib/date";
import { useSettingsStore } from "@/store/settings";

const CATEGORY_SUGGESTIONS = [
  "entretenimento",
  "estudo",
  "treino",
  "auto-cuidado",
  "jogos cognitivos",
  "relacionamento",
  "motivação",
  "saúde",
  "organização",
  "finanças",
];

export function FlexivelModule() {
  const qc = useQueryClient();
  const { log } = useLog();
  const dateFormat = useSettingsStore((s) => s.dateFormat) as DateFormat ?? "DD/MM/YYYY";
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newDate, setNewDate] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const { data, isLoading } = useQuery<{ tasks: FlexibleTaskT[] }>({
    queryKey: ["flexivel"],
    queryFn: async () => {
      const res = await fetch("/api/flexivel");
      return res.json();
    },
  });
  const tasks = data?.tasks ?? [];

  const create = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/flexivel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          category: newCategory || undefined,
          lastCompletedAt: newDate || undefined,
        }),
      });
      if (!res.ok) throw new Error("Falha");
      return res.json();
    },
    onSuccess: async (d) => {
      await log({
        module: "FLEXIVEL",
        action: "CREATE",
        entityId: d.task?.id,
        entityType: "FLEXIBLE_TASK",
        title: `Tarefa flexível criada: "${d.task?.title}"`,
      });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      setNewTitle("");
      setNewCategory("");
      setNewDate("");
      toast.success("Tarefa flexível criada.");
    },
  });

  // Bulk delete
  const bulkDelete = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await fetch("/api/flexivel/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) throw new Error("Falha ao excluir em massa");
      return res.json();
    },
    onSuccess: async (data) => {
      await log({
        module: "FLEXIVEL",
        action: "BULK_DELETE",
        title: `${data.deleted} tarefa(s) excluída(s) em massa`,
      });
      qc.invalidateQueries({ queryKey: ["flexivel"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success(`${data.deleted} tarefa(s) excluída(s).`);
      setSelectedIds(new Set());
      setSelectionMode(false);
    },
  });

  // stats
  const neverDone = tasks.filter((t) => !t.lastCompletedAt);
  const stale = tasks.filter((t) => {
    if (!t.lastCompletedAt) return false;
    const days = diffDaysFromNow(t.lastCompletedAt);
    return days >= 30;
  });
  const recent = tasks.filter((t) => {
    if (!t.lastCompletedAt) return false;
    const days = diffDaysFromNow(t.lastCompletedAt);
    return days >= 0 && days < 30;
  });
  const future = tasks.filter((t) => {
    if (!t.lastCompletedAt) return false;
    return diffDaysFromNow(t.lastCompletedAt) < 0;
  });

  // Category breakdown
  const categoryMap = new Map<string, number>();
  tasks.forEach((t) => {
    const cat = t.category?.trim() || "Sem categoria";
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
  });

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = () => {
    setSelectedIds(new Set(tasks.map((t) => t.id)));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const allSelected = tasks.length > 0 && selectedIds.size === tasks.length;

  return (
    <div className="space-y-5">
      {/* HEADER + STATS */}
      <NeonCard accent="purple" className="p-5">
        <NeonHeader
          title="Tarefas Flexíveis"
          accent="purple"
          subtitle="Atividades esporádicas · contador de dias sem realizar · Razão"
          icon={<Icon name="Shuffle" size={20} />}
        />
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <StatChip label="Total" value={tasks.length} hex="#b14dff" icon="ListChecks" />
          <StatChip label="Nunca feitos" value={neverDone.length} hex="#4d8aff" icon="Infinite" />
          <StatChip label="Parados (>30d)" value={stale.length} hex="#ffb627" icon="Hourglass" />
          <StatChip label="Recentes" value={recent.length} hex="#2bff88" icon="CheckCircle" />
          <StatChip label="Agendados" value={future.length} hex="#22e5ff" icon="Clock" />
        </div>
        {stale.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#ffb627]/40 bg-[#ffb627]/10 p-3 text-sm text-[#ffb627]"
          >
            <Icon name="AlertTriangle" size={16} className="animate-pulse-glow" />
            <span>
              <strong>{stale.length}</strong> tarefa(s) sem realizar há mais de 30 dias.
            </span>
          </motion.div>
        )}
        {/* Category breakdown */}
        {categoryMap.size > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {Array.from(categoryMap.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([cat, count]) => (
                <span
                  key={cat}
                  className="rounded-full border border-[#b14dff]/30 bg-[#b14dff]/10 px-2.5 py-1 text-[10px] font-medium text-[#b14dff]"
                >
                  {cat} ({count})
                </span>
              ))}
          </div>
        )}
      </NeonCard>

      {/* ADD + AI BULK */}
      <NeonCard accent="purple" className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTitle.trim()) create.mutate();
          }}
          className="space-y-3"
        >
          {/* Row 1: Title + Add button */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Icon
                name="Plus"
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b14dff]"
              />
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Nova tarefa flexível..."
                className="border-[#b14dff]/30 bg-card/60 pl-9 focus-visible:border-[#b14dff]/60"
              />
            </div>
            <Button
              type="submit"
              disabled={create.isPending || !newTitle.trim()}
              className="border border-[#b14dff]/50 bg-[#b14dff]/15 text-[#b14dff] hover:bg-[#b14dff]/25"
            >
              <Icon name="Plus" size={14} className="mr-1.5" />
              Adicionar
            </Button>
          </div>
          {/* Row 2: Category + Date */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Icon
                name="Tag"
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#ffb627]"
              />
              <Input
                value={newCategory}
                onChange={(e) => {
                  setNewCategory(e.target.value);
                  setShowSuggestions(e.target.value.length > 0);
                }}
                onFocus={() => setShowSuggestions(newCategory.length > 0)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                placeholder="Razão / Categoria"
                className="border-[#ffb627]/30 bg-card/60 pl-9 focus-visible:border-[#ffb627]/60"
              />
              {/* Category suggestions dropdown */}
              {showSuggestions && (
                <div className="absolute left-0 top-full z-50 mt-1 max-h-32 w-full overflow-y-auto rounded-lg border border-[#ffb627]/30 bg-[#0b0b1c]/95 p-1 shadow-xl backdrop-blur-xl">
                  {CATEGORY_SUGGESTIONS.filter((s) =>
                    s.toLowerCase().includes(newCategory.toLowerCase())
                  ).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onMouseDown={() => {
                        setNewCategory(s);
                        setShowSuggestions(false);
                      }}
                      className="w-full rounded px-2 py-1.5 text-left text-xs text-[#ffb627] hover:bg-[#ffb627]/10"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative w-40">
              <Icon
                name="Calendar"
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#2bff88]"
              />
              <Input
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                placeholder={dateFormat === "DD/MM/YYYY" ? "DD/MM/AAAA" : "MM/DD/YYYY"}
                className="border-[#2bff88]/30 bg-card/60 pl-9 focus-visible:border-[#2bff88]/60"
              />
            </div>
          </div>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <AiBulkInsert
            module="FLEXIVEL"
            accentHex="#b14dff"
            endpoint="/api/flexivel/ai-bulk"
            invalidateKeys={[["flexivel"], ["logs"]]}
            triggerLabel="Inserção em massa IA"
          />
          <span className="text-[10px] text-muted-foreground">
            💡 Adicione título, razão (categoria) e data da última vez. Botão direito → menu de contexto.
          </span>
        </div>
      </NeonCard>

      {/* LIST */}
      <NeonCard accent="purple" className="p-5">
        <NeonHeader
          title="Tarefas"
          accent="purple"
          subtitle="Ordenado: nunca feitos primeiro, depois por data de última conclusão"
          icon={<Icon name="List" size={20} />}
        />

        {/* Selection toolbar */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {!selectionMode ? (
              <Button
                size="sm"
                onClick={() => setSelectionMode(true)}
                className="border border-[#ff3b5c]/40 bg-[#ff3b5c]/8 text-[#ff3b5c] hover:bg-[#ff3b5c]/20 hover:border-[#ff3b5c]/60 transition-all"
              >
                <Icon name="CheckSquare" size={15} className="mr-2" />
                Selecionar para excluir
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  onClick={exitSelectionMode}
                  className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
                >
                  <Icon name="X" size={14} className="mr-1.5" />
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  onClick={allSelected ? deselectAll : selectAll}
                  className="border border-[#22e5ff]/50 bg-[#22e5ff]/15 text-[#22e5ff] hover:bg-[#22e5ff]/25"
                >
                  <Icon name={allSelected ? "SquareMinus" : "SquareCheckBig"} size={14} className="mr-1.5" />
                  {allSelected ? "Desselecionar todos" : "Selecionar todos"}
                </Button>
                {selectedIds.size > 0 && (
                  <Button
                    size="sm"
                    onClick={() => bulkDelete.mutate(Array.from(selectedIds))}
                    disabled={bulkDelete.isPending}
                    className="border border-[#ff3b5c]/60 bg-[#ff3b5c]/20 text-[#ff3b5c] hover:bg-[#ff3b5c]/30 font-semibold shadow-[0_0_12px_rgba(255,59,92,0.15)]"
                  >
                    <Icon name="Trash2" size={14} className="mr-1.5" />
                    {bulkDelete.isPending ? "Excluindo..." : `Excluir ${selectedIds.size} selecionado(s)`}
                  </Button>
                )}
              </>
            )}
          </div>
          {selectionMode && selectedIds.size > 0 && (
            <span className="text-[10px] font-mono text-[#ff3b5c]">
              {selectedIds.size} selecionado(s)
            </span>
          )}
        </div>

        <div className="mt-3 max-h-[36rem] space-y-2 overflow-y-auto pr-1">
          {isLoading && (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl border border-border/30 bg-card/30" />
              ))}
            </div>
          )}
          {!isLoading && tasks.length === 0 && (
            <div
              className="empty-state-container rounded-lg border border-dashed border-[#b14dff]/40"
              style={{ "--card-accent": "#b14dff" } as React.CSSProperties}
            >
              <Icon name="Shuffle" size={32} className="empty-icon mx-auto mb-2 text-[#b14dff]" />
              <p className="empty-text glitch-empty text-sm text-[#b14dff]">
                Nenhuma tarefa flexível. Adicione acima ou use a inserção em massa via IA.
              </p>
            </div>
          )}
          <AnimatePresence mode="popLayout">
            {tasks.map((t) => (
              <FlexivelTaskItem
                key={t.id}
                task={t}
                selectionMode={selectionMode}
                selected={selectedIds.has(t.id)}
                onToggleSelect={() => toggleSelect(t.id)}
              />
            ))}
          </AnimatePresence>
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
