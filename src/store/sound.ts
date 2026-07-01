"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Sound preference store.
 * Persisted to localStorage so the user's preference survives reloads.
 * Default: OFF (sounds can be intrusive; user must opt-in).
 */
interface SoundState {
  enabled: boolean;
  volume: number; // 0..1
  setEnabled: (v: boolean) => void;
  toggle: () => void;
  setVolume: (v: number) => void;
}

export const useSoundStore = create<SoundState>()(
  persist(
    (set) => ({
      enabled: false,
      volume: 0.18,
      setEnabled: (v) => set({ enabled: v }),
      toggle: () => set((s) => ({ enabled: !s.enabled })),
      setVolume: (v) => set({ volume: Math.max(0, Math.min(1, v)) }),
    }),
    { name: "lifeos-sound" }
  )
);
