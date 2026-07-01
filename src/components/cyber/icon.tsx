"use client";

import * as React from "react";
import * as Icons from "lucide-react";
import { cn } from "@/lib/utils";

interface IconProps extends React.HTMLAttributes<HTMLSpanElement> {
  name: string;
  size?: number;
  strokeWidth?: number;
}

export function Icon({ name, size = 18, strokeWidth = 2, className, ...rest }: IconProps) {
  const LucideIcon = (Icons as unknown as Record<
    string,
    React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
  >)[name];

  if (!LucideIcon) {
    return (
      <span
        className={cn("inline-block", className)}
        style={{ width: size, height: size }}
        {...rest}
      />
    );
  }

  return (
    <span className={cn("inline-flex", className)} {...rest}>
      <LucideIcon size={size} strokeWidth={strokeWidth} />
    </span>
  );
}
