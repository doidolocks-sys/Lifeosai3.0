"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type OrbState = "pendente" | "concluida" | "pulada";

interface StatusOrbProps {
  state: OrbState;
  size?: "sm" | "md" | "lg";
  pulse?: boolean;
  onClick?: () => void;
  title?: string;
}

const sizes = {
  sm: "h-4 w-4",
  md: "h-6 w-6",
  lg: "h-8 w-8",
};

export function StatusOrb({
  state,
  size = "md",
  pulse = false,
  onClick,
  title,
}: StatusOrbProps) {
  const palette = {
    pendente: {
      bg: "bg-[#1a1a36]",
      border: "border-[#5a5a8a]/60",
      glow: "rgba(120,120,180,0.3)",
    },
    concluida: {
      bg: "bg-[#2bff88]",
      border: "border-[#2bff88]",
      glow: "rgba(43,255,136,0.7)",
    },
    pulada: {
      bg: "bg-[#ff3b5c]",
      border: "border-[#ff3b5c]",
      glow: "rgba(255,59,92,0.7)",
    },
  }[state];

  const Comp = onClick ? "button" : "span";

  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      title={title}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full border transition-all",
        sizes[size],
        palette.bg,
        palette.border,
        onClick && "cursor-pointer hover:scale-110 active:scale-95",
        pulse && "animate-pulse-glow"
      )}
      style={{ boxShadow: `0 0 12px ${palette.glow}` }}
    >
      {state === "concluida" && (
        <svg
          viewBox="0 0 24 24"
          className="h-2/3 w-2/3 text-[#0a0a14]"
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 13l4 4L19 7" />
        </svg>
      )}
      {state === "pulada" && (
        <svg
          viewBox="0 0 24 24"
          className="h-2/3 w-2/3 text-[#0a0a14]"
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      )}
    </Comp>
  );
}
