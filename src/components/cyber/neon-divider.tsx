"use client";

import { ACCENT_HEX, type ModuleDef } from "@/lib/modules";

interface NeonDividerProps {
  accent?: ModuleDef["accent"];
  label?: string;
  icon?: React.ReactNode;
  className?: string;
}

/**
 * NeonDivider — a horizontal scanline divider with optional label.
 *
 * Visual: ──── ◆ LABEL ◆ ────
 * The line is a gradient from transparent → accent → transparent.
 * Use to separate major sections within a module.
 */
export function NeonDivider({
  accent = "cyan",
  label,
  icon,
  className,
}: NeonDividerProps) {
  const hex = ACCENT_HEX[accent];
  return (
    <div className={`relative flex items-center gap-3 py-1 ${className ?? ""}`}>
      <div
        className="h-px flex-1"
        style={{
          background: `linear-gradient(90deg, transparent, ${hex}66 50%, transparent)`,
        }}
      />
      {label && (
        <div
          className="flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5"
          style={{
            borderColor: `${hex}44`,
            background: `${hex}0d`,
          }}
        >
          {icon}
          <span
            className="text-[9px] font-semibold uppercase tracking-[0.25em]"
            style={{ color: hex }}
          >
            {label}
          </span>
        </div>
      )}
      <div
        className="h-px flex-1"
        style={{
          background: `linear-gradient(90deg, transparent, ${hex}66 50%, transparent)`,
        }}
      />
    </div>
  );
}
