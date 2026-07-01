"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { ACCENT_HEX, type ModuleDef } from "@/lib/modules";

type Accent = ModuleDef["accent"];

interface NeonCardProps extends React.HTMLAttributes<HTMLDivElement> {
  accent?: Accent;
  glow?: boolean;
  hover?: boolean;
  as?: "div" | "section" | "article";
}

const accentBorder: Record<Accent, string> = {
  cyan: "border-[#22e5ff]/30 hover:border-[#22e5ff]/70",
  magenta: "border-[#ff2d95]/30 hover:border-[#ff2d95]/70",
  purple: "border-[#b14dff]/30 hover:border-[#b14dff]/70",
  green: "border-[#2bff88]/30 hover:border-[#2bff88]/70",
  amber: "border-[#ffb627]/30 hover:border-[#ffb627]/70",
  red: "border-[#ff3b5c]/30 hover:border-[#ff3b5c]/70",
  blue: "border-[#4d8aff]/30 hover:border-[#4d8aff]/70",
};

const accentShadow: Record<Accent, string> = {
  cyan: "hover:shadow-[0_0_28px_rgba(34,229,255,0.22)]",
  magenta: "hover:shadow-[0_0_28px_rgba(255,45,149,0.22)]",
  purple: "hover:shadow-[0_0_28px_rgba(177,77,255,0.22)]",
  green: "hover:shadow-[0_0_28px_rgba(43,255,136,0.22)]",
  amber: "hover:shadow-[0_0_28px_rgba(255,182,39,0.22)]",
  red: "hover:shadow-[0_0_28px_rgba(255,59,92,0.22)]",
  blue: "hover:shadow-[0_0_28px_rgba(77,138,255,0.22)]",
};

export function NeonCard({
  accent = "cyan",
  glow = true,
  hover = true,
  className,
  children,
  ...props
}: NeonCardProps) {
  return (
    <div
      className={cn(
        "relative rounded-xl border bg-gradient-to-b from-[#16162e]/85 to-[#0e0e20]/92 backdrop-blur-md",
        "transition-all duration-300",
        accentBorder[accent],
        hover && accentShadow[accent],
        hover && "hover:-translate-y-0.5",
        className
      )}
      style={
        glow
          ? {
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.05), 0 0 22px ${ACCENT_HEX[accent]}14`,
            }
          : undefined
      }
      {...props}
    >
      {/* top accent gradient line */}
      <span
        className="pointer-events-none absolute -top-px left-5 right-5 h-px opacity-50"
        style={{
          background: `linear-gradient(90deg, transparent, ${ACCENT_HEX[accent]}, transparent)`,
        }}
      />
      {/* corner ticks (all 4) */}
      <span
        className="pointer-events-none absolute left-0 top-0 h-3 w-3 rounded-tl-xl border-l border-t"
        style={{ borderColor: `${ACCENT_HEX[accent]}88` }}
      />
      <span
        className="pointer-events-none absolute right-0 top-0 h-3 w-3 rounded-tr-xl border-r border-t"
        style={{ borderColor: `${ACCENT_HEX[accent]}88` }}
      />
      <span
        className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 rounded-bl-xl border-l border-b"
        style={{ borderColor: `${ACCENT_HEX[accent]}88` }}
      />
      <span
        className="pointer-events-none absolute right-0 bottom-0 h-3 w-3 rounded-br-xl border-r border-b"
        style={{ borderColor: `${ACCENT_HEX[accent]}88` }}
      />
      {children}
    </div>
  );
}

interface NeonHeaderProps {
  title: string;
  accent?: Accent;
  subtitle?: string;
  icon?: React.ReactNode;
  right?: React.ReactNode;
}

export function NeonHeader({
  title,
  accent = "cyan",
  subtitle,
  icon,
  right,
}: NeonHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon && (
          <div
            className="flex h-10 w-10 items-center justify-center rounded-lg border"
            style={{
              borderColor: `${ACCENT_HEX[accent]}55`,
              background: `${ACCENT_HEX[accent]}12`,
              color: ACCENT_HEX[accent],
            }}
          >
            {icon}
          </div>
        )}
        <div>
          <h2
            className="font-display text-lg font-bold uppercase tracking-[0.18em]"
            style={{ color: ACCENT_HEX[accent] }}
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {right}
    </div>
  );
}
