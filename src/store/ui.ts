"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Global UI state — drives overlays that can be opened from anywhere
 * via keyboard shortcuts, command palette, or buttons.
 */
interface UIState {
  // overlay toggles
  panicOpen: boolean;
  moodOpen: boolean;
  paletteOpen: boolean;
  aiProviderOpen: boolean;
  quickCaptureOpen: boolean;
  assistantOpen: boolean;
  settingsOpen: boolean;
  // setters
  setPanicOpen: (v: boolean) => void;
  setMoodOpen: (v: boolean) => void;
  setPaletteOpen: (v: boolean) => void;
  setAiProviderOpen: (v: boolean) => void;
  setQuickCaptureOpen: (v: boolean) => void;
  setAssistantOpen: (v: boolean) => void;
  setSettingsOpen: (v: boolean) => void;
  // shortcut hint toast (for sonner)
  lastShortcut?: string;
  setLastShortcut: (s?: string) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      panicOpen: false,
      moodOpen: false,
      paletteOpen: false,
      aiProviderOpen: false,
      quickCaptureOpen: false,
      assistantOpen: false,
      settingsOpen: false,
      setPanicOpen: (v) => set({ panicOpen: v }),
      setMoodOpen: (v) => set({ moodOpen: v }),
      setPaletteOpen: (v) => set({ paletteOpen: v }),
      setAiProviderOpen: (v) => set({ aiProviderOpen: v }),
      setQuickCaptureOpen: (v) => set({ quickCaptureOpen: v }),
      setAssistantOpen: (v) => set({ assistantOpen: v }),
      setSettingsOpen: (v) => set({ settingsOpen: v }),
      setLastShortcut: (s) => set({ lastShortcut: s }),
    }),
    {
      name: "lifeos-ui",
      // don't persist open states — they should start closed on reload
      partialize: () => ({}),
    }
  )
);
