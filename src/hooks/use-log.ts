"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ModuleId } from "@/lib/modules";

interface LogInput {
  module: ModuleId | "DASHBOARD";
  action: string;
  title: string;
  description?: string;
  entityId?: string;
  entityType?: string;
  meta?: Record<string, unknown>;
}

export function useLog() {
  const qc = useQueryClient();
  const log = useCallback(
    async (input: LogInput) => {
      try {
        await fetch("/api/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        qc.invalidateQueries({ queryKey: ["logs"] });
      } catch {
        // silent fail — logging must never break UX
      }
    },
    [qc]
  );
  return { log };
}
