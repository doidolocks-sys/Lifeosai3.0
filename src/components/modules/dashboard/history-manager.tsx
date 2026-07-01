"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { MODULES, MODULE_MAP, ACCENT_HEX } from "@/lib/modules";
import { useToast } from "@/hooks/use-toast";

interface LogEntry {
  id: string;
  module: string;
  action: string;
  title: string;
  description: string | null;
  createdAt: string;
}

const PERIOD_OPTIONS = [
  { value: "all", label: "Todo o período" },
  { value: "1d", label: "Últimas 24h" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "90d", label: "Últimos 90 dias" },
] as const;

function periodToSince(period: string): string | undefined {
  if (period === "all") return undefined;
  const days = { "1d": 1, "7d": 7, "30d": 30, "90d": 90 } as const;
  const d = new Date();
  d.setDate(d.getDate() - days[period as keyof typeof days]);
  return d.toISOString();
}

/**
 * History Manager — full log feed with module filter, period filter, text search,
 * and bulk delete (by module, by period, or all). Expandable/collapsible.
 */
export function HistoryManager() {
  const [expanded, setExpanded] = useState(false);
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [period, setPeriod] = useState<string>("7d");
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();

  const since = periodToSince(period);

  const { data, isLoading } = useQuery<{ logs: LogEntry[] }>({
    queryKey: ["logs", "history", moduleFilter, period, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("limit", "500");
      if (moduleFilter !== "ALL") params.set("module", moduleFilter);
      if (since) params.set("since", since);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/log?${params.toString()}`);
      return res.json();
    },
    enabled: expanded,
  });

  const logs = data?.logs ?? [];

  const clearMutation = useMutation({
    mutationFn: async (args: { module?: string; before?: string; all?: boolean }) => {
      const params = new URLSearchParams();
      if (args.all) {
        // delete everything
      } else {
        if (args.module && args.module !== "ALL")
          params.set("module", args.module);
        if (args.before) params.set("before", args.before);
      }
      const res = await fetch(`/api/log?${params.toString()}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Falha ao limpar histórico");
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Histórico limpo",
        description: `${data.deleted} evento(s) removido(s).`,
      });
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (e: Error) => {
      toast({
        title: "Erro ao limpar",
        description: e.message,
        variant: "destructive",
      });
    },
  });

  const totalCount = logs.length;

  // Group by day for display
  const grouped = useMemo(() => {
    const map = new Map<string, LogEntry[]>();
    for (const log of logs) {
      const day = log.createdAt.slice(0, 10);
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(log);
    }
    return Array.from(map.entries()).sort((a, b) =>
      a[0] < b[0] ? 1 : -1
    );
  }, [logs]);

  return (
    <NeonCard accent="purple" className="p-5">
      <NeonHeader
        title="Gerenciador de Histórico"
        accent="purple"
        subtitle="Filtre, busque e limpe eventos neurais registrados"
        icon={<Icon name="History" size={20} />}
        right={
          <Button
            variant="ghost"
            size="sm"
            className="text-[#b14dff]"
            onClick={() => setExpanded((v) => !v)}
          >
            <Icon
              name={expanded ? "ChevronUp" : "ChevronDown"}
              size={14}
              className="mr-1"
            />
            {expanded ? "Recolher" : "Expandir"}
          </Button>
        }
      />

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            {/* Filters row */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Select value={moduleFilter} onValueChange={setModuleFilter}>
                <SelectTrigger className="h-9 w-[170px] border-[#b14dff]/30 bg-[#b14dff]/5 text-xs">
                  <SelectValue placeholder="Módulo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Todos os módulos</SelectItem>
                  {MODULES.filter((m) => m.id !== "DASHBOARD").map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="DASHBOARD">Dashboard</SelectItem>
                </SelectContent>
              </Select>

              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="h-9 w-[160px] border-[#b14dff]/30 bg-[#b14dff]/5 text-xs">
                  <SelectValue placeholder="Período" />
                </SelectTrigger>
                <SelectContent>
                  {PERIOD_OPTIONS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative flex-1 min-w-[180px]">
                <Icon
                  name="Search"
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar no histórico..."
                  className="h-9 border-[#b14dff]/30 bg-[#b14dff]/5 pl-8 text-xs"
                />
              </div>

              {/* Bulk delete */}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 border border-[#ff3b5c]/40 text-[#ff3b5c] hover:bg-[#ff3b5c]/10 hover:text-[#ff3b5c]"
                    disabled={clearMutation.isPending}
                  >
                    <Icon name="Trash2" size={13} className="mr-1" />
                    Limpar
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="border-[#ff3b5c]/40 bg-[#0e0e20]">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-display text-[#ff3b5c]">
                      Limpar histórico neural?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação remove eventos do log global e NÃO pode ser
                      desfeita. Escolha o escopo:
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="flex flex-col gap-2 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Filtro atual:{" "}
                      <span className="text-foreground">
                        {moduleFilter === "ALL"
                          ? "Todos os módulos"
                          : MODULE_MAP[moduleFilter as keyof typeof MODULE_MAP]?.label ??
                            moduleFilter}
                      </span>{" "}
                      ·{" "}
                      <span className="text-foreground">
                        {PERIOD_OPTIONS.find((p) => p.value === period)?.label}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <AlertDialogAction
                        onClick={() =>
                          clearMutation.mutate({
                            module: moduleFilter,
                            before: since,
                          })
                        }
                        className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
                      >
                        Limpar por filtro atual
                      </AlertDialogAction>
                      <AlertDialogAction
                        onClick={() => clearMutation.mutate({ all: true })}
                        className="border border-[#ff3b5c]/60 bg-[#ff3b5c]/25 text-white hover:bg-[#ff3b5c]/40"
                      >
                        Apagar TUDO
                      </AlertDialogAction>
                    </div>
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="border-border bg-transparent">
                      Cancelar
                    </AlertDialogCancel>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>

            {/* Stats */}
            <div className="mt-3 flex items-center gap-3 text-[10px] uppercase tracking-wider text-muted-foreground">
              <span>
                <span className="font-mono text-[#b14dff]">{totalCount}</span>{" "}
                evento(s)
              </span>
              <span>·</span>
              <span>
                <span className="font-mono text-[#b14dff]">{grouped.length}</span>{" "}
                dia(s)
              </span>
              {isLoading && (
                <span className="flex items-center gap-1 text-[#22e5ff]">
                  <Icon name="Loader2" size={11} className="animate-spin" />
                  carregando
                </span>
              )}
            </div>

            {/* Grouped log list */}
            <div className="mt-3 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
              {logs.length === 0 && !isLoading && (
                <div className="rounded-lg border border-dashed border-border/50 p-8 text-center text-sm text-muted-foreground">
                  <Icon
                    name="Database"
                    size={28}
                    className="mx-auto mb-2 opacity-50"
                  />
                  Nenhum evento encontrado com esses filtros.
                </div>
              )}
              {grouped.map(([day, dayLogs]) => (
                <div key={day}>
                  <div className="sticky top-0 z-10 mb-1.5 bg-[#0e0e20]/90 px-1 py-0.5 font-mono text-[9px] uppercase tracking-[0.25em] text-[#22e5ff]/70 backdrop-blur-sm">
                    ◆ {new Date(day + "T00:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })} · {dayLogs.length} ev
                  </div>
                  <div className="space-y-1">
                    {dayLogs.map((log) => {
                      const m = MODULE_MAP[log.module as keyof typeof MODULE_MAP];
                      const hex = m ? ACCENT_HEX[m.accent] : "#888";
                      return (
                        <div
                          key={log.id}
                          className="group flex items-center gap-2.5 rounded-md border border-border/30 bg-card/20 px-2.5 py-1.5 transition-colors hover:bg-card/40"
                        >
                          <span
                            className="grid h-6 w-6 shrink-0 place-items-center rounded border text-[8px] font-bold"
                            style={{
                              borderColor: `${hex}55`,
                              background: `${hex}12`,
                              color: hex,
                            }}
                          >
                            {log.module.slice(0, 2)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs text-foreground">
                              {log.title}
                            </div>
                            <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
                              {log.action}
                              {log.description ? ` · ${log.description}` : ""}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[9px] text-muted-foreground">
                            {new Date(log.createdAt).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </NeonCard>
  );
}
