"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/cyber/icon";
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";

/**
 * LiveClock — neon-styled clock with date, shown in the header.
 * Updates every second. Uses America/Cuiaba timezone.
 *
 * Uses useSyncExternalStore for hydration-safe subscription. The snapshot
 * (ISO string) is cached at module level and only mutated once per second
 * by the interval, so getSnapshot returns a stable reference between ticks
 * (avoids React's infinite-loop detection).
 */

// Module-level cache — shared across all LiveClock instances.
// Starts as empty string (stable reference) to avoid React's infinite-loop
// detection in useSyncExternalStore. Set to the real ISO value on first
// subscribe registration and updated every second by the interval.
let cachedIso: string = "";
let subscribers: Array<() => void> = [];
let intervalId: ReturnType<typeof setInterval> | null = null;

function tick() {
  cachedIso = new Date().toISOString();
  for (const cb of subscribers) cb();
}

function subscribe(callback: () => void): () => void {
  subscribers.push(callback);
  // Lazily start the interval on first subscriber + seed the value.
  if (intervalId === null) {
    cachedIso = new Date().toISOString();
    intervalId = setInterval(tick, 1000);
  }
  return () => {
    subscribers = subscribers.filter((cb) => cb !== callback);
    if (subscribers.length === 0 && intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
      cachedIso = "";
    }
  };
}

function getSnapshot(): string {
  return cachedIso;
}

function getServerSnapshot(): string {
  return "";
}

export function LiveClock() {
  const iso = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (!iso) {
    return (
      <CyberTooltip label="Relógio neural" description="Sincronização ativa · tz America/Cuiaba" accent="green">
        <div className="hidden h-9 items-center gap-2 rounded-lg border border-[#2bff88]/30 bg-[#2bff88]/5 px-2.5 lg:flex">
          <Icon name="Clock" size={13} className="text-[#2bff88]" />
          <span className="font-mono text-[10px] text-[#2bff88]/60">--:--:--</span>
        </div>
      </CyberTooltip>
    );
  }

  const now = new Date(iso);
  const time = now.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "America/Cuiaba",
  });
  const date = now.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Cuiaba",
  });

  return (
    <CyberTooltip label="Relógio neural" description="Sincronização ativa · tz America/Cuiaba" accent="green">
      <div className="hidden h-9 flex-col justify-center gap-0.5 rounded-lg border border-[#2bff88]/30 bg-[#2bff88]/5 px-2.5 lg:flex">
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2bff88]" />
          <Icon name="Clock" size={11} className="text-[#2bff88]" />
          <span className="font-mono text-[11px] font-bold tracking-wider text-[#2bff88] text-glow-green">
            {time}
          </span>
        </div>
        <span className="pl-3.5 font-mono text-[8px] uppercase tracking-[0.2em] text-[#2bff88]/60">
          {date}
        </span>
      </div>
    </CyberTooltip>
  );
}
