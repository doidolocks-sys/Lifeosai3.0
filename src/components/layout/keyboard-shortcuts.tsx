"use client";

import { useEffect } from "react";
import { useNavStore } from "@/store/nav";
import { useUIStore } from "@/store/ui";
import { useNotificationStore } from "@/store/notifications";
import { MODULES } from "@/lib/modules";
import { toast } from "sonner";
import { Icon } from "@/components/cyber/icon";
import { playSound } from "@/lib/sounds";

/**
 * Global keyboard shortcuts.
 *
 * - 1..7     → switch modules (DASHBOARD, ROTINA, PRAZO, FLEXIVEL, HUMOR, PATERNIDADE, GASTOS)
 * - P        → open Panic Button
 * - M        → open Mood quick-access
 * - N        → toggle Neural Alert notifications
 * - Ctrl/Cmd+K → open Command Palette
 * - Ctrl/Cmd+J → open Quick Capture (AI neural routing)
 * - Ctrl/Cmd+L → open AI Assistant Chat (conversational)
 * - Ctrl/Cmd+, → open Settings modal
 * - Esc      → close any open overlay
 * - ?        → show shortcut cheatsheet toast
 *
 * Ignores shortcuts when the active element is an input/textarea/contenteditable
 * (so user can type normally), except for Ctrl/Cmd+K, Ctrl/Cmd+J, Ctrl/Cmd+L,
 * Ctrl/Cmd+, and Esc.
 */
export function KeyboardShortcuts() {
  const setModule = useNavStore((s) => s.setModule);
  const setPanicOpen = useUIStore((s) => s.setPanicOpen);
  const setMoodOpen = useUIStore((s) => s.setMoodOpen);
  const setPaletteOpen = useUIStore((s) => s.setPaletteOpen);
  const setQuickCaptureOpen = useUIStore((s) => s.setQuickCaptureOpen);
  const setAssistantOpen = useUIStore((s) => s.setAssistantOpen);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  const toggleNotificationPanel = useNotificationStore((s) => s.togglePanel);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable ||
          target.tagName === "SELECT");

      // Esc — always handled
      if (e.key === "Escape") {
        setPanicOpen(false);
        setMoodOpen(false);
        setPaletteOpen(false);
        setQuickCaptureOpen(false);
        setAssistantOpen(false);
        setSettingsOpen(false);
        playSound.close();
        return;
      }

      // Ctrl/Cmd + K — Command Palette (always, even when typing)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
        playSound.open();
        return;
      }

      // Ctrl/Cmd + J — Quick Capture (always, even when typing)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setQuickCaptureOpen(true);
        playSound.open();
        return;
      }

      // Ctrl/Cmd + L — AI Assistant Chat (always, even when typing)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setAssistantOpen(true);
        playSound.open();
        return;
      }

      // Ctrl/Cmd + , (comma) — Settings modal (always, even when typing)
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
        playSound.open();
        return;
      }

      // Skip remaining shortcuts if typing in a field
      if (isTyping) return;

      // 1..7 → switch module
      const numIdx = ["1", "2", "3", "4", "5", "6", "7"].indexOf(e.key);
      if (numIdx >= 0) {
        const mod = MODULES[numIdx];
        if (mod) {
          setModule(mod.id);
          playSound.navigate();
          toast.success(`→ ${mod.label}`, {
            description: `Atalho [${e.key}] · módulo ${mod.shortLabel}`,
            duration: 1200,
            icon: <Icon name={mod.icon} size={14} />,
          });
        }
        return;
      }

      // P → Panic
      if (e.key.toLowerCase() === "p") {
        setPanicOpen(true);
        playSound.panic();
        toast.info("⚡ Panic Button aberto", { duration: 1000 });
        return;
      }

      // M → Mood
      if (e.key.toLowerCase() === "m") {
        setMoodOpen(true);
        playSound.open();
        toast.info("❤️ Humor quick-access aberto", { duration: 1000 });
        return;
      }

      // N → Notifications
      if (e.key.toLowerCase() === "n") {
        toggleNotificationPanel();
        playSound.open();
        toast.info("🔔 Alertas neurais", { duration: 1000 });
        return;
      }

      // ? → cheatsheet
      if (e.key === "?") {
        toast.info("Atalhos do teclado", {
          description:
            "[1..7] módulos · [P] panic · [M] humor · [N] alertas · [Ctrl+K] paleta · [Ctrl+J] capturar · [Ctrl+L] assistente · [Ctrl+,] settings · [Esc] fechar",
          duration: 5000,
        });
        return;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setModule, setPanicOpen, setMoodOpen, setPaletteOpen, setQuickCaptureOpen, setAssistantOpen, setSettingsOpen, toggleNotificationPanel]);

  return null;
}
