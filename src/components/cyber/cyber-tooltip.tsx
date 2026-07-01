"use client";

import * as React from "react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { ACCENT_HEX, type ModuleDef } from "@/lib/modules";
import { cn } from "@/lib/utils";

type Accent = ModuleDef["accent"];

interface CyberTooltipProps {
  children: React.ReactElement;
  label: string;
  /** Optional smaller description shown beneath the label. */
  description?: string;
  /** Optional keyboard shortcut shown in a kbd chip. */
  shortcut?: string;
  accent?: Accent;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  delay?: number;
  className?: string;
}

/**
 * CyberTooltip — wraps any child element with a cyberpunk-styled tooltip.
 *
 * Visual style: dark glass panel with neon border, monospace label,
 * optional kbd shortcut chip. Renders via Radix Tooltip portal so it
 * survives overflow-hidden parents.
 *
 * Usage:
 *   <CyberTooltip label="Editar" shortcut="E" accent="cyan">
 *     <button>...</button>
 *   </CyberTooltip>
 */
export function CyberTooltip({
  children,
  label,
  description,
  shortcut,
  accent = "cyan",
  side = "top",
  align = "center",
  delay = 200,
  className,
}: CyberTooltipProps) {
  const hex = ACCENT_HEX[accent];
  return (
    <Tooltip delayDuration={delay}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side={side}
        align={align}
        sideOffset={6}
        className={cn(
          "border bg-[#0b0b1c]/95 px-2.5 py-1.5 backdrop-blur-xl",
          "shadow-[0_0_18px_rgba(0,0,0,0.6)]",
          className
        )}
        style={{
          borderColor: `${hex}55`,
          boxShadow: `0 0 18px ${hex}33, 0 4px 16px rgba(0,0,0,0.6)`,
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="h-1 w-1 rounded-full"
            style={{ background: hex, boxShadow: `0 0 6px ${hex}` }}
          />
          <span
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.15em]"
            style={{ color: hex }}
          >
            {label}
          </span>
          {shortcut && (
            <kbd
              className="rounded border px-1 py-px font-mono text-[8px]"
              style={{
                borderColor: `${hex}55`,
                background: `${hex}14`,
                color: hex,
              }}
            >
              {shortcut}
            </kbd>
          )}
        </div>
        {description && (
          <div className="mt-1 max-w-[200px] text-[10px] leading-tight text-muted-foreground">
            {description}
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
