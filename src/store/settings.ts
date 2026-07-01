"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Appearance / accessibility settings (persisted to localStorage).
 *
 * These power the global Settings modal:
 *   - scanlinesOn: toggle the CRT scanline overlay in AmbientBackground
 *   - reduceMotion: manual override that flattens framer-motion + CSS animations
 *
 * Theme is fixed cyberpunk dark — no toggle (info-only in the modal).
 */
interface SettingsState {
  scanlinesOn: boolean;
  reduceMotion: boolean;
  setScanlinesOn: (v: boolean) => void;
  setReduceMotion: (v: boolean) => void;
  toggleScanlines: () => void;
  toggleReduceMotion: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      scanlinesOn: true,
      reduceMotion: false,
      setScanlinesOn: (v) => set({ scanlinesOn: v }),
      setReduceMotion: (v) => set({ reduceMotion: v }),
      toggleScanlines: () => set((s) => ({ scanlinesOn: !s.scanlinesOn })),
      toggleReduceMotion: () =>
        set((s) => ({ reduceMotion: !s.reduceMotion })),
    }),
    { name: "lifeos-settings" }
  )
);
