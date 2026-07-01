"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { playSound } from "@/lib/sounds";

interface Achievement {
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
}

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
  achievements: Achievement[];
  unlockedCount: number;
  heatmap: Array<{ day: string; count: number; modules: string[] }>;
  todayKey: string;
}

/**
 * AchievementMonitor — invisible component that watches the /api/streaks
 * endpoint for newly-unlocked achievements and fires celebratory notifications
 * (toast + sound) when one is detected.
 *
 * Uses a ref to track previously-seen unlocked IDs. On first mount, it seeds
 * the ref with current unlocks WITHOUT firing toasts (so we don't celebrate
 * unlocks that happened while the user was away). On subsequent polls, any
 * NEW unlock fires a celebratory toast with the achievement's icon + sound.
 *
 * Polls every 15 seconds when the document is visible (pauses when hidden).
 */
export function AchievementMonitor() {
  // Ref tracks previously-seen unlocked achievement IDs.
  // Initialized to null — first poll seeds it without firing toasts.
  const prevUnlockedRef = useRef<Set<string> | null>(null);

  const { data } = useQuery<StreaksResponse>({
    queryKey: ["streaks"],
    queryFn: async () => {
      const res = await fetch("/api/streaks");
      return res.json();
    },
    // Poll every 15s when visible
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    staleTime: 5_000,
  });

  useEffect(() => {
    if (!data) return;

    const currentUnlocked = new Set(
      data.achievements.filter((a) => a.unlocked).map((a) => a.id)
    );

    if (prevUnlockedRef.current === null) {
      // First poll — seed without celebrating
      prevUnlockedRef.current = currentUnlocked;
      return;
    }

    // Find newly-unlocked achievements (in current but not in previous)
    const newlyUnlocked = data.achievements.filter(
      (a) => a.unlocked && !prevUnlockedRef.current!.has(a.id)
    );

    if (newlyUnlocked.length > 0) {
      // Fire celebratory toast + sound for each new unlock.
      // Rare achievements get a "double chime" (playSound.capture called twice
      // with a 200ms stagger) for a celebratory fanfare effect.
      newlyUnlocked.forEach((ach, i) => {
        setTimeout(() => {
          playSound.capture();
          if (ach.rare) {
            // Double-chime fanfare for rare achievements
            setTimeout(() => playSound.capture(), 200);
          }
          toast.custom(
            () => (
              <AchievementToast achievement={ach} />
            ),
            {
              duration: 6000,
              // @ts-expect-error custom id type
              id: `ach-${ach.id}`,
            }
          );
        }, i * 800); // stagger multiple unlocks
      });

      prevUnlockedRef.current = currentUnlocked;
    } else if (currentUnlocked.size !== prevUnlockedRef.current.size) {
      // Size changed but no new unlocks — means user reset DB or something.
      // Re-seed without celebrating.
      prevUnlockedRef.current = currentUnlocked;
    }
  }, [data]);

  return null;
}

function AchievementToast({ achievement }: { achievement: Achievement }) {
  const isRare = !!achievement.rare;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: "spring", damping: 18, stiffness: 280 }}
      className="relative overflow-hidden rounded-xl border-2 bg-[#0b0b1c]/95 p-4 backdrop-blur-xl"
      style={{
        borderColor: achievement.color,
        boxShadow: isRare
          ? `0 0 48px ${achievement.color}88, 0 0 24px ${achievement.color}55, 0 0 12px ${achievement.color}33`
          : `0 0 32px ${achievement.color}66, 0 0 16px ${achievement.color}33`,
      }}
    >
      {/* shimmer sweep — rare achievements get a stronger, faster sweep */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: isRare ? 0.6 : 0.4,
          background: `linear-gradient(115deg, transparent 30%, ${achievement.color}${
            isRare ? "55" : "33"
          } 50%, transparent 70%)`,
          backgroundSize: "200% 100%",
          animation: isRare
            ? "shimmerMove 1.4s linear infinite"
            : "shimmerMove 2.5s linear infinite",
        }}
      />
      {/* rare achievements: rotating star accents in corners */}
      {isRare && (
        <>
          <span
            className="pointer-events-none absolute right-2 top-2 animate-pulse-glow"
            style={{ color: achievement.color }}
          >
            <Icon name="Star" size={12} />
          </span>
          <span
            className="pointer-events-none absolute bottom-2 left-2 animate-pulse-glow"
            style={{ color: achievement.color, opacity: 0.5 }}
          >
            <Icon name="Sparkles" size={10} />
          </span>
        </>
      )}
      <div className="relative flex items-center gap-3">
        <motion.div
          initial={{ rotate: -180, scale: 0 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: "spring", damping: 12, stiffness: 200, delay: 0.1 }}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2"
          style={{
            borderColor: achievement.color,
            background: `${achievement.color}22`,
            color: achievement.color,
            boxShadow: isRare
              ? `0 0 28px ${achievement.color}aa`
              : `0 0 20px ${achievement.color}88`,
          }}
        >
          <Icon name={achievement.icon} size={22} />
        </motion.div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Icon
              name={isRare ? "Star" : "Trophy"}
              size={11}
              className="text-[#ffb627]"
            />
            <span
              className="text-[10px] font-bold uppercase tracking-[0.25em]"
              style={{ color: achievement.color }}
            >
              {isRare ? "Conquista rara desbloqueada" : "Conquista desbloqueada"}
            </span>
          </div>
          <div className="mt-0.5 font-display text-sm font-bold text-foreground">
            {achievement.label}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {achievement.description}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
