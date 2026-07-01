"use client";

import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { ACCENT_HEX, type ModuleDef } from "@/lib/modules";

interface ModulePlaceholderProps {
  module: ModuleDef;
  phase: string;
}

export function ModulePlaceholder({ module, phase }: ModulePlaceholderProps) {
  const hex = ACCENT_HEX[module.accent];
  return (
    <NeonCard accent={module.accent} className="p-8">
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div
          className="mb-5 grid h-20 w-20 place-items-center rounded-2xl border animate-float"
          style={{
            borderColor: `${hex}55`,
            background: `${hex}12`,
            color: hex,
            boxShadow: `0 0 32px ${hex}33`,
          }}
        >
          <Icon name={module.icon} size={40} />
        </div>
        <h2
          className="font-display text-3xl font-extrabold uppercase tracking-[0.2em]"
          style={{ color: hex }}
        >
          {module.label}
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          {module.description}
        </p>
        <div
          className="mt-6 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em]"
          style={{
            borderColor: `${hex}44`,
            background: `${hex}10`,
            color: hex,
          }}
        >
          <Icon name="Hourglass" size={12} className="animate-spin-slow" />
          {phase}
        </div>
        <div className="mt-8 grid w-full max-w-md grid-cols-3 gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          {["Core data", "State machine", "AI hooks"].map((s) => (
            <div
              key={s}
              className="rounded-md border border-border/60 bg-card/40 px-2 py-3 text-center"
            >
              {s}
            </div>
          ))}
        </div>
      </div>
    </NeonCard>
  );
}
