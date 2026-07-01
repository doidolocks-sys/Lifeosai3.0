"use client";

import { useState } from "react";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { AiImportPanel } from "@/components/modules/dashboard/ai-import-panel";

/**
 * Data toolbar — export all data as JSON / SQL (download), AI import,
 * with a summary of record counts.
 */
export function DataToolbar({
  counts,
}: {
  counts: {
    logs: number;
    routine: number;
    prazo: number;
    flexivel: number;
    moods: number;
    activities: number;
    bills: number;
    blocks: number;
  };
}) {
  const [exportingJson, setExportingJson] = useState(false);
  const [exportingSql, setExportingSql] = useState(false);
  const { toast } = useToast();

  const totalRecords =
    counts.logs +
    counts.routine +
    counts.prazo +
    counts.flexivel +
    counts.moods +
    counts.activities +
    counts.bills +
    counts.blocks;

  const downloadBlob = (content: string, mime: string, filename: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    setExportingJson(true);
    try {
      const res = await fetch("/api/export");
      if (!res.ok) throw new Error("Falha na exportação JSON");
      const data = await res.json();
      downloadBlob(
        JSON.stringify(data, null, 2),
        "application/json",
        `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`
      );
      toast({
        title: "Exportação JSON concluída",
        description: `${totalRecords} registro(s) exportado(s).`,
      });
    } catch (e) {
      toast({
        title: "Erro na exportação",
        description: (e as Error).message,
        variant: "destructive",
      });
    } finally {
      setExportingJson(false);
    }
  };

  const handleExportSql = async () => {
    setExportingSql(true);
    try {
      const res = await fetch("/api/export-sql");
      if (!res.ok) throw new Error("Falha na exportação SQL");
      const sql = await res.text();
      downloadBlob(
        sql,
        "application/sql",
        `lifeos-export-${new Date().toISOString().slice(0, 10)}.sql`
      );
      toast({
        title: "Exportação SQL concluída",
        description: `${totalRecords} registro(s) em formato SQL.`,
      });
    } catch (e) {
      toast({
        title: "Erro na exportação",
        description: (e as Error).message,
        variant: "destructive",
      });
    } finally {
      setExportingSql(false);
    }
  };

  const statCards = [
    { label: "Logs", value: counts.logs, color: "#b14dff" },
    { label: "Rotina", value: counts.routine, color: "#2bff88" },
    { label: "Prazo", value: counts.prazo, color: "#ffb627" },
    { label: "Flex", value: counts.flexivel, color: "#b14dff" },
    { label: "Humor", value: counts.moods, color: "#ff2d95" },
    { label: "Atividades", value: counts.activities, color: "#4d8aff" },
    { label: "Contas", value: counts.bills, color: "#ff3b5c" },
    { label: "Orçamento", value: counts.blocks, color: "#22e5ff" },
  ];

  return (
    <NeonCard accent="cyan" className="relative overflow-hidden p-5">
      <div className="absolute -right-20 -top-20 h-48 w-48 rounded-full bg-[#22e5ff]/8 blur-3xl" />
      <NeonHeader
        title="Central de Dados"
        accent="cyan"
        subtitle="Backup, migração e entrada neural — JSON / SQL / IA"
        icon={<Icon name="Database" size={20} />}
        right={
          <div className="flex flex-wrap gap-2">
            <AiImportPanel />
            <Button
              onClick={handleExportJson}
              disabled={exportingJson}
              className="border border-[#22e5ff]/50 bg-[#22e5ff]/15 text-[#22e5ff] hover:bg-[#22e5ff]/25 hover:text-[#22e5ff]"
            >
              <Icon
                name={exportingJson ? "Loader2" : "Download"}
                size={14}
                className={`mr-1.5 ${exportingJson ? "animate-spin" : ""}`}
              />
              {exportingJson ? "..." : "JSON"}
            </Button>
            <Button
              onClick={handleExportSql}
              disabled={exportingSql}
              className="border border-[#b14dff]/50 bg-[#b14dff]/15 text-[#b14dff] hover:bg-[#b14dff]/25 hover:text-[#b14dff]"
            >
              <Icon
                name={exportingSql ? "Loader2" : "FileCode2"}
                size={14}
                className={`mr-1.5 ${exportingSql ? "animate-spin" : ""}`}
              />
              {exportingSql ? "..." : "SQL"}
            </Button>
          </div>
        }
      />
      <div className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {statCards.map((s) => (
          <div
            key={s.label}
            className="rounded-lg border border-border/40 bg-card/30 px-2.5 py-2 text-center transition-all hover:scale-105"
            style={{ boxShadow: `0 0 12px ${s.color}10` }}
          >
            <div
              className="font-mono text-lg font-bold"
              style={{ color: s.color, textShadow: `0 0 8px ${s.color}66` }}
            >
              {s.value}
            </div>
            <div className="text-[8px] uppercase tracking-[0.2em] text-muted-foreground">
              {s.label}
            </div>
          </div>
        ))}
      </div>
      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>
          Total:{" "}
          <span className="font-mono text-[#22e5ff]">{totalRecords}</span>{" "}
          registro(s)
        </span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-[#2bff88]">
            <Icon name="ShieldCheck" size={11} />
            backup local
          </span>
          <span className="flex items-center gap-1 text-[#b14dff]">
            <Icon name="Lock" size={11} />
            apiKey redacted
          </span>
        </span>
      </div>
    </NeonCard>
  );
}
