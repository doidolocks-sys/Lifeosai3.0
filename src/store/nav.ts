"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ModuleId } from "@/lib/modules";

interface NavState {
  activeModule: ModuleId;
  setModule: (id: ModuleId) => void;
  // sub-navigation key per module (e.g. tab inside Rotina)
  subNav: Partial<Record<ModuleId, string>>;
  setSubNav: (module: ModuleId, key: string) => void;
  // mobile sidebar open
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}

export const useNavStore = create<NavState>()(
  persist(
    (set) => ({
      activeModule: "DASHBOARD",
      setModule: (id) => set({ activeModule: id, sidebarOpen: false }),
      subNav: {},
      setSubNav: (module, key) =>
        set((s) => ({ subNav: { ...s.subNav, [module]: key } })),
      sidebarOpen: false,
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
    }),
    { name: "lifeos-nav" }
  )
);
