"use client";

import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { useNavStore } from "@/store/nav";
import { useUIStore } from "@/store/ui";

interface TodayData {
  date: string;
  dayKey: string;
  totalActions: number;
  moodToday: boolean;
  rotina: {
    pending: Array<{ id: string; title: string; tags: string | null }>;
    pendingCount: number;
    skippedCount: number;
    doneCount: number;
    progress: number;
  };
  prazo: {
    overdue: Array<{
      id: string;
      title: string;
      dueDate: string;
      daysLate: number;
    }>;
    today: Array<{ id: string; title: string; dueDate: string }>;
    soon: Array<{
      id: string;
      title: string;
      dueDate: string;
      daysLeft: number;
    }>;
  };
  flexivel: {
    stale: Array<{
      id: string;
      title: string;
      category: string | null;
      lastCompletedAt: string | null;
      daysSince: number | null;
    }>;
  };
  gastos: {
    overdue: Array<{
      id: string;
      label: string;
      amount: number;
      dueDate: string | null;
      category: string | null;
    }>;
    today: Array<{
      id: string;
      label: string;
      amount: number;
      category: string | null;
    }>;
    soon: Array<{
      id: string;
      label: string;
      amount: number;
      dueDate: string;
      daysLeft: number;
    }>;
  };
  humor: {
    registeredToday: boolean;
    lastAt: string | null;
    daysSinceLast: number | null;
  };
  paternidade: {
    pending: Array<{
      id: string;
      title: string;
      category: string | null;
    }>;
  };
}

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * HOJE panel — aggregates everything due today/now across all modules.
 * Acts as the user's "command center for the day".
 */
export function TodayPanel() {
  const setModule = useNavStore((s) => s.setModule);
  const setMoodOpen = useUIStore((s) => s.setMoodOpen);

  const { data, isLoading } = useQuery<TodayData>({
    queryKey: ["today"],
    queryFn: async () => {
      const res = await fetch("/api/today");
      return res.json();
    },
    refetchOnWindowFocus: false,
  });

  if (isLoading || !data) {
    return (
      <NeonCard accent="green" className="relative overflow-hidden p-5">
        <NeonHeader
          title="HOJE"
          accent="green"
          subtitle="Carregando itens do dia..."
          icon={<Icon name="CalendarClock" size={20} className="animate-pulse" />}
        />
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-lg border border-[#2bff88]/10 bg-[#2bff88]/5"
            />
          ))}
        </div>
      </NeonCard>
    );
  }

  const isAllDone = data.totalActions === 0;
  const rotinaProgress = data.rotina.progress;

  // Severity ranking
  const hasOverdue =
    data.prazo.overdue.length > 0 || data.gastos.overdue.length > 0;

  return (
    <NeonCard
      accent={isAllDone ? "green" : hasOverdue ? "red" : "amber"}
      className="relative overflow-hidden p-5 animate-boot"
    >
      {/* ambient glows */}
      <div className="absolute -right-20 -top-20 h-48 w-48 rounded-full bg-[#2bff88]/8 blur-3xl" />
      <div className="absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[#ffb627]/8 blur-3xl" />

      <NeonHeader
        title="HOJE"
        accent={isAllDone ? "green" : hasOverdue ? "red" : "amber"}
        subtitle={`Central do dia · ${new Date().toLocaleDateString("pt-BR", {
          weekday: "long",
          day: "2-digit",
          month: "long",
        })}`}
        icon={
          <Icon
            name={isAllDone ? "CheckCircle2" : "CalendarClock"}
            size={20}
            className={isAllDone ? "text-[#2bff88]" : "animate-pulse-glow"}
          />
        }
        right={
          <div className="flex items-center gap-2">
            <div className="rounded-full border border-[#2bff88]/30 bg-[#2bff88]/10 px-2.5 py-1 text-[10px] font-mono font-bold text-[#2bff88]">
              {data.totalActions} ação(ões)
            </div>
          </div>
        }
      />

      {/* TOP STRIP — Rotina progress bar */}
      <div className="relative mt-4 rounded-lg border border-[#2bff88]/30 bg-gradient-to-br from-[#2bff88]/8 to-transparent p-3">
        <div className="mb-2 flex items-center justify-between">
          <button
            onClick={() => setModule("ROTINA")}
            className="group flex items-center gap-2 text-[#2bff88] hover:underline"
          >
            <Icon name="Repeat" size={14} />
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">
              Rotina diária
            </span>
            <Icon
              name="ArrowRight"
              size={11}
              className="transition-transform group-hover:translate-x-1"
            />
          </button>
          <span className="font-mono text-xs text-muted-foreground">
            {data.rotina.doneCount}/{data.rotina.doneCount + data.rotina.pendingCount + data.rotina.skippedCount}{" "}
            · {rotinaProgress}%
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[#2bff88]/10">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${rotinaProgress}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="h-full rounded-full bg-[#2bff88]"
            style={{ boxShadow: "0 0 12px #2bff88" }}
          />
        </div>
        {data.rotina.pending.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {data.rotina.pending.slice(0, 4).map((t) => (
              <span
                key={t.id}
                className="rounded-md border border-[#2bff88]/20 bg-[#2bff88]/5 px-2 py-0.5 text-[10px] text-foreground/80"
              >
                {t.title}
              </span>
            ))}
            {data.rotina.pending.length > 4 && (
              <span className="px-1 py-0.5 text-[10px] text-muted-foreground">
                +{data.rotina.pending.length - 4}
              </span>
            )}
          </div>
        )}
      </div>

      {/* GRID of priority sections */}
      <div className="relative mt-3 grid gap-2 sm:grid-cols-2">
        {/* OVERDUE — PRAZO */}
        <SectionCard
          accent="#ff3b5c"
          icon="AlarmClock"
          title="Atrasado · Tarefas"
          count={data.prazo.overdue.length}
          onClick={() => setModule("PRAZO")}
          empty="Nenhuma tarefa atrasada"
        >
          {data.prazo.overdue.slice(0, 3).map((t) => (
            <PriorityItem
              key={t.id}
              title={t.title}
              meta={`${t.daysLate}d atrasada`}
              tone="red"
            />
          ))}
        </SectionCard>

        {/* OVERDUE — GASTOS */}
        <SectionCard
          accent="#ff3b5c"
          icon="Wallet"
          title="Atrasado · Contas"
          count={data.gastos.overdue.length}
          onClick={() => setModule("GASTOS")}
          empty="Nenhuma conta atrasada"
        >
          {data.gastos.overdue.slice(0, 3).map((b) => (
            <PriorityItem
              key={b.id}
              title={b.label}
              meta={formatBRL(b.amount)}
              tone="red"
            />
          ))}
        </SectionCard>

        {/* DUE TODAY — PRAZO */}
        <SectionCard
          accent="#ffb627"
          icon="Clock"
          title="Vence hoje · Tarefas"
          count={data.prazo.today.length}
          onClick={() => setModule("PRAZO")}
          empty="Nada vence hoje"
        >
          {data.prazo.today.slice(0, 3).map((t) => (
            <PriorityItem key={t.id} title={t.title} meta="hoje" tone="amber" />
          ))}
        </SectionCard>

        {/* DUE TODAY — GASTOS */}
        <SectionCard
          accent="#ffb627"
          icon="CreditCard"
          title="Vence hoje · Contas"
          count={data.gastos.today.length}
          onClick={() => setModule("GASTOS")}
          empty="Nenhuma conta hoje"
        >
          {data.gastos.today.slice(0, 3).map((b) => (
            <PriorityItem
              key={b.id}
              title={b.label}
              meta={formatBRL(b.amount)}
              tone="amber"
            />
          ))}
        </SectionCard>

        {/* FLEXIVEL stale */}
        <SectionCard
          accent="#b14dff"
          icon="Inbox"
          title="Flexíveis paradas"
          count={data.flexivel.stale.length}
          onClick={() => setModule("FLEXIVEL")}
          empty="Tudo em movimento"
        >
          {data.flexivel.stale.slice(0, 3).map((t) => (
            <PriorityItem
              key={t.id}
              title={t.title}
              meta={
                t.daysSince === null
                  ? "Nunca feito"
                  : `${t.daysSince}d parada`
              }
              tone="purple"
            />
          ))}
        </SectionCard>

        {/* HUMOR */}
        <SectionCard
          accent="#ff2d95"
          icon="HeartPulse"
          title="Humor"
          count={data.moodToday ? 0 : 1}
          onClick={() => setMoodOpen(true)}
          empty="Registrado hoje"
        >
          {!data.moodToday && (
            <PriorityItem
              title="Registrar humor"
              meta={
                data.humor.daysSinceLast === null
                  ? "Nunca registrado"
                  : `${data.humor.daysSinceLast}d atrás`
              }
              tone="magenta"
            />
          )}
        </SectionCard>

        {/* PATERNIDADE */}
        {data.paternidade.pending.length > 0 && (
          <SectionCard
            accent="#4d8aff"
            icon="Baby"
            title="Paternidade · ideais"
            count={data.paternidade.pending.length}
            onClick={() => setModule("PATERNIDADE")}
            empty="Tudo feito"
          >
            {data.paternidade.pending.slice(0, 3).map((a) => (
              <PriorityItem
                key={a.id}
                title={a.title}
                meta={a.category ?? "atividade"}
                tone="blue"
              />
            ))}
          </SectionCard>
        )}

        {/* PRAZO SOON */}
        {data.prazo.soon.length > 0 && (
          <SectionCard
            accent="#22e5ff"
            icon="CalendarClock"
            title="Próximos 3 dias"
            count={data.prazo.soon.length}
            onClick={() => setModule("PRAZO")}
            empty="Nada próximo"
          >
            {data.prazo.soon.slice(0, 3).map((t) => (
              <PriorityItem
                key={t.id}
                title={t.title}
                meta={`${t.daysLeft}d`}
                tone="cyan"
              />
            ))}
          </SectionCard>
        )}
      </div>

      {/* ALL DONE banner */}
      <AnimatePresence>
        {isAllDone && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative mt-3 rounded-lg border border-[#2bff88]/40 bg-gradient-to-br from-[#2bff88]/12 to-transparent p-4 text-center"
          >
            <Icon
              name="Trophy"
              size={28}
              className="mx-auto mb-1 text-[#2bff88] animate-pulse-glow"
            />
            <p className="text-sm font-semibold text-[#2bff88]">
              Tudo em dia. Dia dominado. ⚡
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Nenhuma ação pendente para hoje. Aproveite para descansar ou
              planejar o amanhã.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer actions */}
      <div className="relative mt-4 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setModule("ROTINA")}
          className="border border-[#2bff88]/30 text-[#2bff88] hover:bg-[#2bff88]/10 hover:text-[#2bff88]"
        >
          <Icon name="Repeat" size={12} className="mr-1.5" />
          Abrir Rotina
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setModule("PRAZO")}
          className="border border-[#ffb627]/30 text-[#ffb627] hover:bg-[#ffb627]/10 hover:text-[#ffb627]"
        >
          <Icon name="AlarmClock" size={12} className="mr-1.5" />
          Ver Prazos
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setModule("GASTOS")}
          className="border border-[#ff3b5c]/30 text-[#ff3b5c] hover:bg-[#ff3b5c]/10 hover:text-[#ff3b5c]"
        >
          <Icon name="Wallet" size={12} className="mr-1.5" />
          Ver Gastos
        </Button>
      </div>
    </NeonCard>
  );
}

// ===== Sub-components =====

function SectionCard({
  accent,
  icon,
  title,
  count,
  onClick,
  empty,
  children,
}: {
  accent: string;
  icon: string;
  title: string;
  count: number;
  onClick: () => void;
  empty: string;
  children?: React.ReactNode;
}) {
  const isEmpty = count === 0;
  return (
    <button
      onClick={onClick}
      className="group relative overflow-hidden rounded-lg border bg-card/30 px-3 py-2.5 text-left transition-all hover:bg-card/50"
      style={{
        borderColor: isEmpty ? "rgba(255,255,255,0.06)" : `${accent}40`,
        boxShadow: isEmpty ? "none" : `0 0 12px ${accent}10`,
      }}
    >
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon
            name={icon}
            size={12}
            style={{ color: isEmpty ? "var(--muted-foreground)" : accent }}
          />
          <span
            className="text-[10px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: isEmpty ? "var(--muted-foreground)" : accent }}
          >
            {title}
          </span>
        </div>
        {!isEmpty && (
          <span
            className="rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold"
            style={{ background: `${accent}22`, color: accent }}
          >
            {count}
          </span>
        )}
      </div>
      {isEmpty ? (
        <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
          <Icon name="Check" size={10} className="text-[#2bff88]" />
          {empty}
        </div>
      ) : (
        <div className="space-y-1">{children}</div>
      )}
    </button>
  );
}

function PriorityItem({
  title,
  meta,
  tone,
}: {
  title: string;
  meta: string;
  tone: "red" | "amber" | "purple" | "magenta" | "blue" | "cyan";
}) {
  const toneColor: Record<typeof tone, string> = {
    red: "#ff3b5c",
    amber: "#ffb627",
    purple: "#b14dff",
    magenta: "#ff2d95",
    blue: "#4d8aff",
    cyan: "#22e5ff",
  };
  const c = toneColor[tone];
  return (
    <div className="flex items-center justify-between gap-2 rounded border border-border/30 bg-background/40 px-2 py-1">
      <span className="min-w-0 flex-1 truncate text-[11px] text-foreground">
        {title}
      </span>
      <span
        className="shrink-0 font-mono text-[9px] font-bold uppercase"
        style={{ color: c }}
      >
        {meta}
      </span>
    </div>
  );
}
