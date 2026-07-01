"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { NeonCard, NeonHeader } from "@/components/cyber/neon-card";
import { NeonDivider } from "@/components/cyber/neon-divider";
import { Icon } from "@/components/cyber/icon";
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";

interface StreaksResponse {
  streaks: {
    rotina: number;
    mood: number;
    capture: number;
    bestRotina: number;
  };
  totals: {
    logs: number;
    routineDone: number;
    moods: number;
    billsPaid: number;
    activities: number;
  };
  achievements: Array<{
    id: string;
    label: string;
    description: string;
    icon: string;
    color: string;
    unlocked: boolean;
    progress: number;
    metric: string;
    rare?: boolean;
    tier?: 1 | 2;
  }>;
  unlockedCount: number;
  heatmap: Array<{ day: string; count: number; modules: string[] }>;
  todayKey: string;
}

/**
 * StreaksAchievements — gamification panel showing:
 *   (1) Current streak counters (rotina / mood / capture)
 *   (2) 14-day activity heatmap (GitHub-style contribution grid)
 *   (3) Achievement badges with progress bars
 *
 * Designed to drive habit formation. Each streak has a flame intensity that
 * grows with the streak count. Locked achievements show progress to unlock.
 */
export function StreaksAchievements() {
  const { data, isLoading } = useQuery<StreaksResponse>({
    queryKey: ["streaks"],
    queryFn: async () => {
      const res = await fetch("/api/streaks");
      return res.json();
    },
    staleTime: 30_000,
  });

  return (
    <NeonCard accent="green" className="relative overflow-hidden p-5">
      {/* ambient blobs */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[#2bff88]/8 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-[#ffb627]/8 blur-3xl" />

      <NeonHeader
        title="Sequências & Conquistas"
        accent="green"
        subtitle="Gamificação neural · mantenha a consistência"
        icon={<Icon name="Trophy" size={20} className="animate-pulse-glow" />}
        right={
          data && (
            <div className="flex items-center gap-2 rounded-lg border border-[#2bff88]/30 bg-[#2bff88]/5 px-3 py-1.5">
              <Icon name="Award" size={14} className="text-[#ffb627]" />
              <span className="font-mono text-xs font-bold text-[#2bff88]">
                {data.unlockedCount}
                <span className="text-muted-foreground">/{data.achievements.length}</span>
              </span>
            </div>
          )
        }
      />

      <div className="relative mt-4 grid gap-4 lg:grid-cols-3">
        {/* ===== STREAKS ===== */}
        <div className="lg:col-span-1">
          <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
            Sequências atuais
          </h4>
          <div className="space-y-2">
            <StreakRow
              label="Rotina diária"
              icon="Repeat"
              color="#2bff88"
              current={data?.streaks.rotina ?? 0}
              best={data?.streaks.bestRotina ?? 0}
              loading={isLoading}
            />
            <StreakRow
              label="Humor"
              icon="HeartPulse"
              color="#ff2d95"
              current={data?.streaks.mood ?? 0}
              best={null}
              loading={isLoading}
            />
            <StreakRow
              label="Captura neural"
              icon="Zap"
              color="#22e5ff"
              current={data?.streaks.capture ?? 0}
              best={null}
              loading={isLoading}
            />
          </div>

          {/* heatmap */}
          <h4 className="mb-2 mt-4 text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
            Atividade (14 dias)
          </h4>
          <Heatmap data={data?.heatmap} loading={isLoading} todayKey={data?.todayKey} />
        </div>

        {/* ===== ACHIEVEMENTS ===== */}
        <div className="lg:col-span-2">
          <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
            Conquistas
          </h4>
          {isLoading ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-lg border border-border/30 bg-card/20"
                />
              ))}
            </div>
          ) : (
            <>
              {/* COMMON (tier-1 + tier-2 milestones) */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {data?.achievements
                  .filter((a) => !a.rare)
                  .map((a, i) => (
                    <AchievementBadge key={a.id} achievement={a} index={i} />
                  ))}
              </div>

              {/* RARE divider */}
              <div className="my-4">
                <NeonDivider
                  accent="amber"
                  label="Raros"
                  icon={
                    <Icon
                      name="Star"
                      size={11}
                      className="text-[#ffb627]"
                    />
                  }
                />
              </div>

              {/* RARE ACHIEVEMENTS */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {data?.achievements
                  .filter((a) => a.rare)
                  .map((a, i) => (
                    <AchievementBadge
                      key={a.id}
                      achievement={a}
                      index={i}
                    />
                  ))}
              </div>
            </>
          )}
        </div>
      </div>
    </NeonCard>
  );
}

function StreakRow({
  label,
  icon,
  color,
  current,
  best,
  loading,
}: {
  label: string;
  icon: string;
  color: string;
  current: number;
  best: number | null;
  loading: boolean;
}) {
  // Flame intensity grows with streak (max 7 flames for 7+)
  const flameCount = Math.min(7, current);
  const hasStreak = current > 0;

  return (
    <div
      className="flex items-center justify-between rounded-lg border bg-[#0b0b1c]/50 px-3 py-2"
      style={{ borderColor: `${color}33` }}
    >
      <div className="flex items-center gap-2.5">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md border"
          style={{
            borderColor: `${color}55`,
            background: `${color}14`,
            color,
          }}
        >
          <Icon name={icon} size={14} />
        </span>
        <div>
          <div className="text-xs font-semibold text-foreground">{label}</div>
          {best !== null && best > 0 && (
            <div className="font-mono text-[9px] text-muted-foreground">
              recorde: {best}d
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {/* flame indicators */}
        {hasStreak && (
          <div className="hidden items-center gap-0.5 sm:flex">
            {Array.from({ length: flameCount }).map((_, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.05 }}
                style={{
                  color: i < 3 ? "#ffb627" : i < 6 ? "#ff2d95" : "#ff3b5c",
                  textShadow: `0 0 6px ${i < 3 ? "#ffb627" : i < 6 ? "#ff2d95" : "#ff3b5c"}`,
                }}
                className="text-[10px]"
              >
                ▲
              </motion.span>
            ))}
          </div>
        )}
        <div
          className="rounded-md border px-2 py-0.5 font-mono text-sm font-bold"
          style={{
            borderColor: `${color}55`,
            background: `${color}14`,
            color,
          }}
        >
          {loading ? "…" : `${current}d`}
        </div>
      </div>
    </div>
  );
}

function Heatmap({
  data,
  loading,
  todayKey,
}: {
  data: Array<{ day: string; count: number; modules: string[] }> | undefined;
  loading: boolean;
  todayKey?: string;
}) {
  if (loading || !data) {
    return (
      <div className="flex gap-1">
        {Array.from({ length: 14 }).map((_, i) => (
          <div
            key={i}
            className="h-6 flex-1 animate-pulse rounded-sm bg-card/30"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex gap-1">
      {data.map((d) => {
        const intensity =
          d.count === 0
            ? 0
            : d.count < 2
              ? 1
              : d.count < 5
                ? 2
                : d.count < 10
                  ? 3
                  : 4;
        const isToday = d.day === todayKey;
        const colors = [
          "bg-card/30",
          "bg-[#2bff88]/25",
          "bg-[#2bff88]/50",
          "bg-[#2bff88]/75",
          "bg-[#2bff88]",
        ];
        const glow = intensity >= 3 ? "shadow-[0_0_8px_rgba(43,255,136,0.4)]" : "";
        return (
          <CyberTooltip
            key={d.day}
            label={formatDay(d.day)}
            description={`${d.count} evento(s)${d.modules.length > 0 ? ` · ${d.modules.join(", ")}` : ""}`}
            accent={intensity >= 3 ? "green" : "purple"}
            side="bottom"
          >
            <div
              className={`relative h-6 flex-1 rounded-sm border transition-all hover:scale-110 ${colors[intensity]} ${glow} ${
                isToday ? "border-[#22e5ff]" : "border-transparent"
              }`}
            >
              {isToday && (
                <span className="absolute -top-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#22e5ff]" />
              )}
            </div>
          </CyberTooltip>
        );
      })}
    </div>
  );
}

function AchievementBadge({
  achievement,
  index,
}: {
  achievement: StreaksResponse["achievements"][number];
  index: number;
}) {
  const { unlocked, color, icon, label, description, progress, metric, rare } =
    achievement;
  // Rare achievements get a gold star border + glow + RARE badge.
  // Locked tier-2 milestones display their requirement metric.
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: index * 0.04 }}
      className="relative overflow-hidden rounded-lg border p-3"
      style={{
        borderColor: rare
          ? unlocked
            ? `${color}aa`
            : "rgba(255,182,39,0.35)"
          : unlocked
            ? `${color}66`
            : "rgba(255,255,255,0.1)",
        background: rare
          ? unlocked
            ? `linear-gradient(135deg, ${color}2a, ${color}0a)`
            : `linear-gradient(135deg, rgba(255,182,39,0.05), rgba(255,182,39,0.02))`
          : unlocked
            ? `linear-gradient(135deg, ${color}1a, ${color}08)`
            : "rgba(11,11,28,0.5)",
        boxShadow: rare
          ? unlocked
            ? `0 0 18px ${color}66, 0 0 36px ${color}33`
            : `0 0 10px rgba(255,182,39,0.18)`
          : undefined,
      }}
    >
      {/* RARE badge (upper-right corner) */}
      {rare && (
        <div
          className="pointer-events-none absolute right-1 top-1 z-10 flex items-center gap-0.5 rounded border px-1 py-px"
          style={{
            borderColor: `${color}66`,
            background: `${color}1a`,
          }}
        >
          <Icon name="Star" size={8} style={{ color }} />
          <span
            className="font-mono text-[7px] font-bold uppercase tracking-[0.15em]"
            style={{ color }}
          >
            Rara
          </span>
        </div>
      )}
      {/* shimmer effect for unlocked */}
      {unlocked && (
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background: `linear-gradient(115deg, transparent 30%, ${color}${
              rare ? "55" : "33"
            } 50%, transparent 70%)`,
            backgroundSize: "200% 100%",
            animation: rare
              ? "shimmerMove 1.6s linear infinite"
              : "shimmerMove 3s linear infinite",
          }}
        />
      )}
      <div className="relative flex flex-col items-center text-center">
        <div
          className="mb-2 grid h-10 w-10 place-items-center rounded-full border"
          style={{
            borderColor: unlocked
              ? `${color}88`
              : rare
                ? "rgba(255,182,39,0.3)"
                : "rgba(255,255,255,0.15)",
            background: unlocked
              ? `${color}22`
              : rare
                ? "rgba(255,182,39,0.06)"
                : "rgba(255,255,255,0.04)",
            color: unlocked
              ? color
              : rare
                ? "rgba(255,182,39,0.5)"
                : "rgba(255,255,255,0.3)",
            boxShadow: unlocked
              ? `0 0 14px ${color}${rare ? "66" : "44"}`
              : rare
                ? `0 0 8px rgba(255,182,39,0.18)`
                : "none",
          }}
        >
          <Icon name={unlocked ? icon : "Lock"} size={16} />
        </div>
        <div
          className="text-[10px] font-bold leading-tight"
          style={{
            color: unlocked
              ? color
              : rare
                ? "rgba(255,182,39,0.7)"
                : "rgba(255,255,255,0.5)",
          }}
        >
          {label}
        </div>
        <div className="mt-0.5 text-[9px] leading-tight text-muted-foreground">
          {description}
        </div>
        {/* progress bar */}
        <div className="mt-2 w-full">
          <div className="h-1 overflow-hidden rounded-full bg-card/40">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${progress * 100}%`,
                background: unlocked
                  ? `linear-gradient(90deg, ${color}, ${color}aa)`
                  : rare
                    ? `linear-gradient(90deg, ${color}66, ${color}33)`
                    : color,
                boxShadow: unlocked
                  ? `0 0 6px ${color}88`
                  : rare
                    ? `0 0 4px ${color}44`
                    : "none",
              }}
            />
          </div>
          <div
            className="mt-1 font-mono text-[9px]"
            style={{
              color: unlocked
                ? color
                : rare
                  ? "rgba(255,182,39,0.6)"
                  : "rgba(255,255,255,0.4)",
            }}
          >
            {unlocked
              ? "✓ desbloqueada"
              : rare
                ? `★ ${metric}`
                : metric}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function formatDay(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Cuiaba",
  });
}
