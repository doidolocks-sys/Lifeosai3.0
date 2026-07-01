"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useUIStore } from "@/store/ui";
import { useNavStore } from "@/store/nav";
import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { MODULES, ACCENT_HEX } from "@/lib/modules";
import { cn } from "@/lib/utils";

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: string;
  hex: string;
  section: "Módulos" | "Ações";
  keywords?: string;
  run: () => void;
  shortcut?: string;
}

/**
 * Command Palette — Ctrl/Cmd+K.
 * Searchable list of all navigation + actions. Keyboard-driven:
 *   ↑↓ to navigate, Enter to run, Esc to close.
 *
 * The outer component only renders the overlay; the actual palette content
 * is mounted fresh each time `open` flips to true (via `key`), so all
 * internal state (query, activeIdx) starts clean without needing effects
 * that reset state — avoiding cascading renders.
 */
export function CommandPalette() {
  const open = useUIStore((s) => s.paletteOpen);
  const setOpen = useUIStore((s) => s.setPaletteOpen);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[60] grid place-items-start justify-center bg-black/80 p-4 pt-[12vh] backdrop-blur-md sm:pt-[15vh]"
        >
          <motion.div
            initial={{ scale: 0.95, y: -10, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: -10, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl"
          >
            {/* `key="palette"` ensures a fresh mount every open so internal
                state (query, activeIdx) starts clean without effects. */}
            <PaletteContent key="palette" onClose={() => setOpen(false)} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function PaletteContent({ onClose }: { onClose: () => void }) {
  const setModule = useNavStore((s) => s.setModule);
  const setPanicOpen = useUIStore((s) => s.setPanicOpen);
  const setMoodOpen = useUIStore((s) => s.setMoodOpen);
  const setQuickCaptureOpen = useUIStore((s) => s.setQuickCaptureOpen);
  const setAssistantOpen = useUIStore((s) => s.setAssistantOpen);
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);

  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // focus input on mount (no state set, just DOM)
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);

  const commands = useMemo<Command[]>(() => {
    const modCommands: Command[] = MODULES.map((m, i) => ({
      id: `mod-${m.id}`,
      label: m.label,
      hint: m.description,
      icon: m.icon,
      hex: ACCENT_HEX[m.accent],
      section: "Módulos",
      keywords: `${m.id} ${m.shortLabel} ${m.label} ${m.description}`.toLowerCase(),
      run: () => {
        setModule(m.id);
        onClose();
      },
      shortcut: `${i + 1}`,
    }));
    const actionCommands: Command[] = [
      {
        id: "act-settings",
        label: "Configurações do sistema",
        hint: "Preferências globais · aparência, sons, sistema",
        icon: "Settings",
        hex: "#b14dff",
        section: "Ações",
        keywords: "settings configurações preferencias preferences sistema aparência sons tema",
        run: () => {
          setSettingsOpen(true);
          onClose();
        },
        shortcut: "⌘,",
      },
      {
        id: "act-assistant",
        label: "Assistente Neural — conversa com a IA",
        hint: "Pergunte sobre seus dados · IA consulta todos os módulos",
        icon: "Bot",
        hex: "#b14dff",
        section: "Ações",
        keywords: "assistant chat ai conversa pergunta ajuda assistente bot",
        run: () => {
          setAssistantOpen(true);
          onClose();
        },
        shortcut: "⌘L",
      },
      {
        id: "act-quick-capture",
        label: "Quick Capture Neural",
        hint: "Captura uma ideia · a IA decide onde guardar",
        icon: "Zap",
        hex: "#2bff88",
        section: "Ações",
        keywords: "capture quick capturar idea ideia anotar lembrar",
        run: () => {
          setQuickCaptureOpen(true);
          onClose();
        },
        shortcut: "⌘J",
      },
      {
        id: "act-panic",
        label: "Panic Button — o que eu faço agora?",
        hint: "IA cruza dados dos módulos e gera recomendação neural",
        icon: "Zap",
        hex: "#ff3b5c",
        section: "Ações",
        keywords: "panic ai ajuda o que fazer urgente",
        run: () => {
          setPanicOpen(true);
          onClose();
        },
        shortcut: "P",
      },
      {
        id: "act-mood",
        label: "Registrar Humor",
        hint: "Quick-access no header · 5 classificações + intensidade",
        icon: "HeartPulse",
        hex: "#ff2d95",
        section: "Ações",
        keywords: "mood humor emocao registrar",
        run: () => {
          setMoodOpen(true);
          onClose();
        },
        shortcut: "M",
      },
      {
        id: "act-command-center",
        label: "AI Command Center",
        hint: "Painel unificado: Briefing + Capture + Scanner + Assistente",
        icon: "Cpu",
        hex: "#22e5ff",
        section: "Ações",
        keywords: "command center ai briefing capture scanner assistente neural centro comando",
        run: () => {
          // Navigate to dashboard first, then scroll to command center
          setModule("DASHBOARD");
          onClose();
          setTimeout(() => {
            const el = document.querySelector("[data-command-center]");
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 200);
        },
      },
    ];
    return [...modCommands, ...actionCommands];
  }, [setModule, setPanicOpen, setMoodOpen, setQuickCaptureOpen, setAssistantOpen, setSettingsOpen, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) =>
      (c.keywords ?? c.label.toLowerCase()).includes(q)
    );
  }, [commands, query]);

  // derived: clamp activeIdx against current filtered length without setState-in-effect
  const safeActiveIdx = Math.min(activeIdx, Math.max(0, filtered.length - 1));

  // scroll active into view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-cmd-idx="${safeActiveIdx}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIdx]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      filtered[safeActiveIdx]?.run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <NeonCard accent="cyan" glow className="overflow-hidden p-0">
      {/* search input */}
      <div className="relative border-b border-[#22e5ff]/20 bg-[#0b0b1c]/60 p-3">
        <Icon
          name="Search"
          size={16}
          className="absolute left-5 top-1/2 -translate-y-1/2 text-[#22e5ff]"
        />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
          }}
          onKeyDown={onKey}
          placeholder="Digite para buscar módulos, ações..."
          className="w-full bg-transparent pl-7 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70"
        />
        <kbd className="absolute right-4 top-1/2 -translate-y-1/2 rounded border border-border/60 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">
          Esc
        </kbd>
      </div>

      {/* results */}
      <div ref={listRef} className="max-h-[55vh] overflow-y-auto p-2">
        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <Icon
              name="SearchX"
              size={28}
              className="mx-auto mb-2 opacity-50"
            />
            Nenhum comando encontrado para &ldquo;{query}&rdquo;.
          </div>
        )}

        {(["Módulos", "Ações"] as const).map((section) => {
          const items = filtered.filter((c) => c.section === section);
          if (items.length === 0) return null;
          return (
            <div key={section} className="mb-2">
              <div className="px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                {section}
              </div>
              <div className="space-y-0.5">
                {items.map((c) => {
                  const idx = filtered.indexOf(c);
                  const active = idx === safeActiveIdx;
                  return (
                    <button
                      key={c.id}
                      data-cmd-idx={idx}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => c.run()}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-all",
                        active
                          ? "bg-card/70"
                          : "border-transparent hover:bg-card/40"
                      )}
                      style={{
                        borderColor: active ? `${c.hex}55` : undefined,
                        boxShadow: active ? `0 0 14px ${c.hex}22` : undefined,
                      }}
                    >
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-md border"
                        style={{
                          borderColor: `${c.hex}66`,
                          background: `${c.hex}14`,
                          color: c.hex,
                        }}
                      >
                        <Icon name={c.icon} size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className="truncate text-sm font-medium"
                          style={{ color: active ? c.hex : undefined }}
                        >
                          {c.label}
                        </div>
                        {c.hint && (
                          <div className="truncate text-[10px] text-muted-foreground">
                            {c.hint}
                          </div>
                        )}
                      </div>
                      {c.shortcut && (
                        <kbd className="shrink-0 rounded border border-border/60 bg-card/60 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                          {c.shortcut}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* footer */}
      <div className="border-t border-[#22e5ff]/15 bg-[#0b0b1c]/60 px-4 py-2 text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
        <span className="flex items-center gap-2">
          <Icon name="Command" size={11} className="text-[#22e5ff]" />
          ↑↓ navegar · enter executar · esc fechar
        </span>
      </div>
    </NeonCard>
  );
}
