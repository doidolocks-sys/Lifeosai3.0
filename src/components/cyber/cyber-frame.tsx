"use client";

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Accent = "cyan" | "magenta" | "purple" | "green" | "amber" | "red" | "blue";

const ACCENT_VAR: Record<Accent, string> = {
  cyan: "#22e5ff",
  magenta: "#ff2d95",
  purple: "#b14dff",
  green: "#2bff88",
  amber: "#ffb627",
  red: "#ff3b5c",
  blue: "#4d8aff",
};

/**
 * CyberFrame — decorative wrapper with animated corner brackets + optional
 * top accent bar + scanline. Use to elevate key panels.
 */
export function CyberFrame({
  children,
  accent = "cyan",
  className,
  showCorners = true,
  showScanline = false,
  glow = false,
}: {
  children: ReactNode;
  accent?: Accent;
  className?: string;
  showCorners?: boolean;
  showScanline?: boolean;
  glow?: boolean;
}) {
  const hex = ACCENT_VAR[accent];
  return (
    <div
      className={cn("relative", className)}
      style={{
        ...(glow
          ? { boxShadow: `0 0 24px ${hex}22, inset 0 0 0 1px ${hex}22` }
          : {}),
      }}
    >
      {/* top accent bar */}
      <div
        className="absolute -top-px left-4 right-4 h-px opacity-60"
        style={{
          background: `linear-gradient(90deg, transparent, ${hex}, transparent)`,
        }}
      />
      {/* corner brackets */}
      {showCorners && (
        <>
          <span
            className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l-1.5 border-t-1.5 opacity-70"
            style={{ borderColor: hex }}
          />
          <span
            className="pointer-events-none absolute right-1.5 top-1.5 h-3 w-3 border-r-1.5 border-t-1.5 opacity-70"
            style={{ borderColor: hex }}
          />
          <span
            className="pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 border-b-1.5 border-l-1.5 opacity-70"
            style={{ borderColor: hex }}
          />
          <span
            className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b-1.5 border-r-1.5 opacity-70"
            style={{ borderColor: hex }}
          />
        </>
      )}
      {/* scanline overlay */}
      {showScanline && (
        <span
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 1px, transparent 1px, transparent 3px)",
            mixBlendMode: "multiply",
          }}
        />
      )}
      {children}
    </div>
  );
}
