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
import { AiBulkInsert } from "@/components/cyber/ai-bulk-insert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { useLog } from "@/hooks/use-log";
import { useReorderPaternidade } from "@/hooks/use-reorder-paternidade";
import { toast } from "sonner";
import { ageFromBirth, formatAge } from "@/lib/date";
import { ActivityItem, type FatherhoodActivityT } from "./activity-item";

/** Amber is the Paternidade accent color throughout the module. */
const AMBER = "#ffb627";

interface FatherhoodSettingsT {
  id: string;
  parentBirth: string;
  childBirth: string;
  childName: string;
  lastInsightAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PaternidadeData {
  settings: FatherhoodSettingsT;
  activities: FatherhoodActivityT[];
}

type StatusFilter = "TODAS" | "PENDENTES" | "FEITAS";
type CategoryFilter = "ALL" | "motor" | "cognitive" | "emotional" | "creative";

export function PaternidadeModule() {
  const qc = useQueryClient();
  const { log } = useLog();
  const reorder = useReorderPaternidade();

  // DnD sensors — PointerSensor requires 5px movement before activating
  // (so clicks on the status orb / edit / delete buttons inside the row don't
  // start a drag). KeyboardSensor enables accessible reordering with arrows.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // ───────── form state (add activity) ─────────
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCat, setNewCat] = useState<string>(""); // "" = none
  const [newMin, setNewMin] = useState("");
  const [newMax, setNewMax] = useState("");

  // ───────── filter state ─────────
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("TODAS");
  const [catFilter, setCatFilter] = useState<CategoryFilter>("ALL");

  // ───────── AI suggest focus ─────────
  const [aiFocus, setAiFocus] = useState("");

  // ───────── data ─────────
  const { data, isLoading } = useQuery<PaternidadeData>({
    queryKey: ["paternidade"],
    queryFn: async () => {
      const res = await fetch("/api/paternidade");
      if (!res.ok) throw new Error("Falha ao carregar paternidade");
      return res.json();
    },
  });

  const settings = data?.settings;
  const activities = data?.activities ?? [];

  // Child age breakdown for the settings card.
  const childAge = settings ? ageFromBirth(settings.childBirth) : null;

  // ───────── mutations ─────────
  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["paternidade"] });
    qc.invalidateQueries({ queryKey: ["logs"] });
  };

  const createActivity = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/paternidade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          description: newDesc || undefined,
          category: newCat || undefined,
          ageMinMonths: newMin ? Number(newMin) : undefined,
          ageMaxMonths: newMax ? Number(newMax) : undefined,
        }),
      });
      if (!res.ok) throw new Error("Falha ao criar atividade");
      return res.json();
    },
    onSuccess: async (d) => {
      await log({
        module: "PATERNIDADE",
        action: "CREATE",
        entityId: d.activity?.id,
        entityType: "FATHERHOOD_ACTIVITY",
        title: `Atividade criada: "${d.activity?.title}"`,
      });
      invalidateAll();
      setNewTitle("");
      setNewDesc("");
      setNewCat("");
      setNewMin("");
      setNewMax("");
      toast.success("Atividade adicionada.");
      setStatusFilter("TODAS");
    },
    onError: () => toast.error("Não foi possível criar a atividade."),
  });

  const aiSuggest = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/paternidade/ai-suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focus: aiFocus.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Falha na IA");
      return data as { created: FatherhoodActivityT[]; count: number; message?: string };
    },
    onSuccess: async (data) => {
      await log({
        module: "PATERNIDADE",
        action: "AI_SUGGEST",
        title: `IA sugeriu ${data.count} atividade(s) para ${settings?.childName ?? "o filho"}`,
        description: aiFocus.trim() ? `Foco: ${aiFocus.trim()}` : undefined,
        entityType: "FATHERHOOD_ACTIVITY",
        meta: { count: data.count, focus: aiFocus.trim() || null },
      });
      invalidateAll();
      toast.success(data.message ?? `${data.count} atividades sugeridas pela IA.`);
      setAiFocus("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // ───────── derived: buckets + filtered list ─────────
  const pending = activities.filter((a) => !a.doneAt);
  const done = activities.filter((a) => !!a.doneAt);

  // Sort: pending first by `order` asc (DnD-managed) with createdAt desc as
  // tiebreaker (so newly-created activities with default order=0 still stack
  // newest-first), then done by doneAt desc.
  const sorted = (() => {
    const p = [...pending].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
    const d = [...done].sort(
      (a, b) =>
        new Date(b.doneAt ?? b.createdAt).getTime() -
        new Date(a.doneAt ?? a.createdAt).getTime()
    );
    return [...p, ...d];
  })();

  const visible = sorted.filter((a) => {
    const statusOk =
      statusFilter === "TODAS"
        ? true
        : statusFilter === "PENDENTES"
        ? !a.doneAt
        : !!a.doneAt;
    const catOk = catFilter === "ALL" ? true : a.category === catFilter;
    return statusOk && catOk;
  });

  // DnD reorder handler — only fires when statusFilter === "PENDENTES"
  // (the list is wrapped in DndContext + SortableContext only in that tab).
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = visible.findIndex((a) => a.id === active.id);
    const newIndex = visible.findIndex((a) => a.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(visible, oldIndex, newIndex);
    // Renumber visible pendentes 0..N-1 in their new visual order.
    const items = reordered.map((a, i) => ({ id: a.id, order: i }));

    // Optimistic update — patch the `order` field of affected activities in
    // the cache (preserving `settings`) so the list instantly reflects the
    // new order. The server's response will reconcile any drift.
    qc.setQueryData<PaternidadeData>(["paternidade"], (old) => {
      if (!old) return old;
      const orderMap = new Map(items.map((it) => [it.id, it.order]));
      const newActivities = old.activities.map((a) =>
        orderMap.has(a.id) ? { ...a, order: orderMap.get(a.id)! } : a
      );
      return { ...old, activities: newActivities };
    });

    reorder.mutate(items);
  };

  return (
    <div className="space-y-5">
      {/* SECTION 1 — Settings + Age Card */}
      <NeonCard accent="amber" className="p-5">
        <NeonHeader
          title="Paternidade"
          accent="amber"
          subtitle="Acompanhamento do desenvolvimento do filho · atividades por faixa etária"
          icon={<Icon name="Baby" size={20} />}
          right={
            settings && (
              <SettingsDialog settings={settings} onSaved={invalidateAll} />
            )
          }
        />

        {!settings || !childAge ? (
          <div className="mt-6 grid place-items-center rounded-xl border border-dashed border-[#ffb627]/30 p-10 text-center">
            <Icon name="Baby" size={32} className="mb-2 text-[#ffb627]" />
            <p className="text-sm text-muted-foreground">
              Carregando dados do filho…
            </p>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
            {/* avatar */}
            <div className="flex shrink-0 items-center justify-center">
              <div
                className="grid h-20 w-20 place-items-center rounded-full border-2"
                style={{
                  borderColor: `${AMBER}66`,
                  background: `${AMBER}12`,
                  boxShadow: `0 0 22px ${AMBER}33`,
                }}
              >
                <Icon name="Baby" size={36} style={{ color: AMBER }} />
              </div>
            </div>

            {/* name + age */}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-display text-2xl font-bold text-foreground">
                  {settings.childName}
                </span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Filho
                </span>
              </div>
              <div
                className="mt-1 font-display text-3xl font-bold"
                style={{ color: AMBER }}
              >
                {formatAge(settings.childBirth)}
              </div>

              {/* breakdown chips */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <BreakdownChip label="Anos" value={childAge.years} hex={AMBER} />
                <BreakdownChip
                  label="Meses"
                  value={childAge.months}
                  hex="#22e5ff"
                />
                <BreakdownChip label="Dias" value={childAge.days} hex="#b14dff" />
                <BreakdownChip
                  label="Total meses"
                  value={childAge.totalMonths}
                  hex="#2bff88"
                />
                <BreakdownChip
                  label="Total dias"
                  value={childAge.totalDays}
                  hex="#ff2d95"
                />
              </div>
            </div>
          </div>
        )}
      </NeonCard>

      {/* SECTION 2 — AI Tools Row */}
      <NeonCard accent="amber" className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          {/* AI suggest */}
          <div className="flex-1">
            <label className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              <Icon name="Sparkles" size={11} className="text-[#ffb627]" />
              Foco da IA (opcional)
            </label>
            <Input
              value={aiFocus}
              onChange={(e) => setAiFocus(e.target.value)}
              placeholder="Ex.: Trabalhar coordenação motora fina"
              className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !aiSuggest.isPending) {
                  e.preventDefault();
                  aiSuggest.mutate();
                }
              }}
            />
          </div>
          <Button
            onClick={() => aiSuggest.mutate()}
            disabled={aiSuggest.isPending}
            className="border border-[#ffb627]/50 bg-[#ffb627]/15 text-[#ffb627] hover:bg-[#ffb627]/25"
          >
            <Icon
              name={aiSuggest.isPending ? "Loader2" : "Wand2"}
              size={14}
              className={`mr-1.5 ${aiSuggest.isPending ? "animate-spin" : ""}`}
            />
            {aiSuggest.isPending ? "Gerando…" : "Sugerir atividades IA"}
          </Button>

          {/* AI bulk insert (reusable) */}
          <AiBulkInsert
            module="PATERNIDADE"
            accentHex={AMBER}
            endpoint="/api/paternidade/ai-bulk"
            invalidateKeys={[["paternidade"], ["logs"]]}
            triggerLabel="Inserção em massa IA"
          />
        </div>
        <p className="mt-2 text-[10px] text-muted-foreground">
          💡 A IA gera 5 atividades apropriadas para a idade atual do filho, ou
          extrai atividades de um texto colado. Botão direito num item abre o
          menu de contexto (Editar / Excluir / Link Externo / Link Interno /
          Marcar como feita).
        </p>
      </NeonCard>

      {/* SECTION 3 — Add Activity Form */}
      <NeonCard accent="amber" className="p-5">
        <NeonHeader
          title="Nova atividade"
          accent="amber"
          subtitle="Adicione manualmente uma atividade para fazer com o filho"
          icon={<Icon name="PlusCircle" size={18} />}
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTitle.trim()) createActivity.mutate();
          }}
          className="mt-4 space-y-3"
        >
          <Input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Título da atividade (ex.: Brincar de empilhar blocos)"
            required
            className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
          />

          <Textarea
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Descrição / como fazer / benefício (opcional)"
            rows={2}
            className="resize-none border-[#ffb627]/30 bg-card/60 text-sm focus-visible:border-[#ffb627]/60"
          />

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-2">
              <label className="mb-1 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Categoria
              </label>
              <Select value={newCat} onValueChange={(v) => setNewCat(v === "none" ? "" : v)}>
                <SelectTrigger className="border-[#ffb627]/30 bg-card/60 focus:border-[#ffb627]/60">
                  <SelectValue placeholder="— sem categoria —" />
                </SelectTrigger>
                <SelectContent className="border-[#ffb627]/30 bg-[#0b0b1c]/95">
                  <SelectItem value="none">— sem categoria —</SelectItem>
                  <SelectItem value="motor">Motor</SelectItem>
                  <SelectItem value="cognitive">Cognitivo</SelectItem>
                  <SelectItem value="emotional">Emocional</SelectItem>
                  <SelectItem value="creative">Criativo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Idade mín. (m)
              </label>
              <Input
                type="number"
                min={0}
                value={newMin}
                onChange={(e) => setNewMin(e.target.value)}
                placeholder="ex.: 6"
                className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Idade máx. (m)
              </label>
              <Input
                type="number"
                min={0}
                value={newMax}
                onChange={(e) => setNewMax(e.target.value)}
                placeholder="ex.: 12"
                className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={createActivity.isPending || !newTitle.trim()}
              className="border border-[#ffb627]/50 bg-[#ffb627]/15 text-[#ffb627] hover:bg-[#ffb627]/25"
            >
              <Icon name="Plus" size={14} className="mr-1.5" />
              {createActivity.isPending ? "Adicionando…" : "Adicionar atividade"}
            </Button>
          </div>
        </form>
      </NeonCard>

      {/* SECTION 4 — Activity List */}
      <NeonCard accent="amber" className="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <NeonHeader
            title="Atividades"
            accent="amber"
            subtitle={`${activities.length} no total · ${pending.length} pendente(s) · ${done.length} feita(s)`}
            icon={<Icon name="ListChecks" size={18} />}
          />
          {/* category filter */}
          <div className="flex items-center gap-2">
            <label className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Categoria
            </label>
            <Select
              value={catFilter}
              onValueChange={(v) => setCatFilter(v as CategoryFilter)}
            >
              <SelectTrigger className="h-9 w-40 border-[#ffb627]/30 bg-card/60 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-[#ffb627]/30 bg-[#0b0b1c]/95">
                <SelectItem value="ALL">Todas as categorias</SelectItem>
                <SelectItem value="motor">Motor</SelectItem>
                <SelectItem value="cognitive">Cognitivo</SelectItem>
                <SelectItem value="emotional">Emocional</SelectItem>
                <SelectItem value="creative">Criativo</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* status tabs */}
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as StatusFilter)}
          className="mt-4"
        >
          <TabsList className="grid w-full grid-cols-3 bg-card/40 sm:w-auto sm:grid-cols-3">
            <TabsTrigger
              value="TODAS"
              className="data-[state=active]:bg-[#b14dff]/20 data-[state=active]:text-[#b14dff]"
            >
              <Icon name="List" size={12} className="mr-1" />
              Todas
              <CountBadge>{activities.length}</CountBadge>
            </TabsTrigger>
            <TabsTrigger
              value="PENDENTES"
              className="data-[state=active]:bg-[#ffb627]/20 data-[state=active]:text-[#ffb627]"
            >
              <Icon name="Clock" size={12} className="mr-1" />
              Pendentes
              <CountBadge>{pending.length}</CountBadge>
            </TabsTrigger>
            <TabsTrigger
              value="FEITAS"
              className="data-[state=active]:bg-[#2bff88]/20 data-[state=active]:text-[#2bff88]"
            >
              <Icon name="CheckCircle2" size={12} className="mr-1" />
              Feitas
              <CountBadge>{done.length}</CountBadge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* hint visual: only on Pendentes tab */}
        {statusFilter === "PENDENTES" && (
          <div className="mt-4 mb-3 flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <Icon name="GripVertical" size={11} />
            <span>Arraste para reordenar · prioridade do dia</span>
          </div>
        )}

        {/* list */}
        <div className="max-h-[36rem] space-y-2 overflow-y-auto pr-1">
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

          {!isLoading && visible.length === 0 && (
            <EmptyState
              hasActivities={activities.length > 0}
              statusFilter={statusFilter}
            />
          )}

          {statusFilter === "PENDENTES" &&
          !isLoading &&
          visible.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={visible.map((a) => a.id)}
                strategy={verticalListSortingStrategy}
              >
                <AnimatePresence mode="popLayout">
                  {visible.map((a) => (
                    <ActivityItem
                      key={a.id}
                      activity={a}
                      childTotalMonths={childAge?.totalMonths ?? null}
                      sortable
                    />
                  ))}
                </AnimatePresence>
              </SortableContext>
            </DndContext>
          ) : (
            <AnimatePresence mode="popLayout">
              {visible.map((a) => (
                <ActivityItem
                  key={a.id}
                  activity={a}
                  childTotalMonths={childAge?.totalMonths ?? null}
                />
              ))}
            </AnimatePresence>
          )}
        </div>
      </NeonCard>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Subcomponents
// ───────────────────────────────────────────────────────────────────────────

function BreakdownChip({
  label,
  value,
  hex,
}: {
  label: string;
  value: number;
  hex: string;
}) {
  return (
    <div
      className="rounded-lg border bg-card/30 px-2 py-1"
      style={{ borderColor: `${hex}33` }}
    >
      <div
        className="font-display text-base font-bold leading-none"
        style={{ color: hex }}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[8px] uppercase tracking-[0.15em] text-muted-foreground">
        {label}
      </div>
    </div>
  );
}

function CountBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1.5 rounded-full bg-border/40 px-1.5 py-0.5 text-[9px] font-mono leading-none">
      {children}
    </span>
  );
}

function EmptyState({
  hasActivities,
  statusFilter,
}: {
  hasActivities: boolean;
  statusFilter: StatusFilter;
}) {
  const text =
    !hasActivities
      ? "Nenhuma atividade ainda. Adicione acima ou peça sugestões à IA."
      : statusFilter === "PENDENTES"
      ? "Nenhuma atividade pendente neste filtro. Tudo em dia!"
      : statusFilter === "FEITAS"
      ? "Nenhuma atividade concluída ainda. Bora pra cima!"
      : "Nenhuma atividade encontrada para este filtro de categoria.";

  return (
    <div
      className="empty-state-container rounded-lg border border-dashed border-[#ffb627]/40"
      style={{ "--card-accent": "#ffb627" } as React.CSSProperties}
    >
      <Icon name="Baby" size={32} className="empty-icon mx-auto mb-2 text-[#ffb627]" />
      <p className="empty-text glitch-empty text-sm text-[#ffb627]">{text}</p>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Settings dialog — separate component to keep the main module readable.
// ───────────────────────────────────────────────────────────────────────────

function SettingsDialog({
  settings,
  onSaved,
}: {
  settings: FatherhoodSettingsT;
  onSaved: () => void;
}) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [open, setOpen] = useState(false);
  const [childName, setChildName] = useState(settings.childName);
  const [childBirth, setChildBirth] = useState(
    settings.childBirth.slice(0, 10)
  );
  const [parentBirth, setParentBirth] = useState(
    settings.parentBirth.slice(0, 10)
  );

  const save = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/paternidade/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          childName: childName.trim(),
          childBirth,
          parentBirth,
        }),
      });
      if (!res.ok) throw new Error("Falha ao salvar");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "PATERNIDADE",
        action: "SETTINGS_UPDATE",
        title: `Perfil do filho atualizado: ${childName.trim()}`,
        entityType: "FATHERHOOD_SETTINGS",
      });
      qc.invalidateQueries({ queryKey: ["paternidade"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      onSaved();
      toast.success("Perfil atualizado.");
      setOpen(false);
    },
    onError: () => toast.error("Não foi possível salvar o perfil."),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="border border-[#ffb627]/40 bg-[#ffb627]/10 text-[#ffb627] hover:bg-[#ffb627]/20"
        >
          <Icon name="Settings" size={14} className="mr-1.5" />
          Editar perfil
        </Button>
      </DialogTrigger>
      <DialogContent className="border-[#ffb627]/30 bg-[#0b0b1c]/95 backdrop-blur-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-[#ffb627]">
            Perfil do filho
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Nome do filho
            </label>
            <Input
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
              className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Nascimento do filho
            </label>
            <Input
              type="date"
              value={childBirth}
              onChange={(e) => setChildBirth(e.target.value)}
              className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Nascimento do pai
            </label>
            <Input
              type="date"
              value={parentBirth}
              onChange={(e) => setParentBirth(e.target.value)}
              className="border-[#ffb627]/30 bg-card/60 focus-visible:border-[#ffb627]/60"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            className="text-muted-foreground"
          >
            Cancelar
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={
              save.isPending || !childName.trim() || !childBirth || !parentBirth
            }
            className="border border-[#ffb627]/50 bg-[#ffb627]/15 text-[#ffb627] hover:bg-[#ffb627]/25"
          >
            <Icon name="Save" size={14} className="mr-1.5" />
            {save.isPending ? "Salvando…" : "Salvar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
