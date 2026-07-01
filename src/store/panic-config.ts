"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ModuleId } from "@/lib/modules";

/**
 * Panic Button configuration store (persisted to localStorage).
 *
 * The user chooses WHICH modules the AI should consider when generating a
 * "what should I do now?" recommendation. This is the strict-rule requirement:
 * "DEVE SER POSSIVEL CONFIGURAR QUAIS DADOS A I.A VAI CONSIDERAR".
 */
interface PanicConfigState {
  /** modules the AI is allowed to read when generating a panic recommendation */
  enabledModules: ModuleId[];
  /** whether the last response should be cached in-UI */
  lastResponse: string | null;
  lastRunAt: string | null;
  toggleModule: (id: ModuleId) => void;
  setEnabled: (ids: ModuleId[]) => void;
  setLastResponse: (text: string | null) => void;
  reset: () => void;
}

// default: the actionable task modules (DASHBOARD is the hub, not a data source)
const DEFAULT_ENABLED: ModuleId[] = [
  "ROTINA",
  "PRAZO",
  "FLEXIVEL",
  "HUMOR",
];

export const usePanicConfig = create<PanicConfigState>()(
  persist(
    (set, get) => ({
      enabledModules: DEFAULT_ENABLED,
      lastResponse: null,
      lastRunAt: null,
      toggleModule: (id) => {
        const cur = get().enabledModules;
        const next = cur.includes(id)
          ? cur.filter((m) => m !== id)
          : [...cur, id];
        set({ enabledModules: next });
      },
      setEnabled: (ids) => set({ enabledModules: ids }),
      setLastResponse: (text) =>
        set({ lastResponse: text, lastRunAt: text ? new Date().toISOString() : null }),
      reset: () =>
        set({
          enabledModules: DEFAULT_ENABLED,
          lastResponse: null,
          lastRunAt: null,
        }),
    }),
    { name: "lifeos-panic-config" }
  )
);
