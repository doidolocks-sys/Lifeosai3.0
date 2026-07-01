"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useNavStore } from "@/store/nav";
import { MODULES, ACCENT_HEX, MODULE_MAP, type ModuleId } from "@/lib/modules";
import { Icon } from "@/components/cyber/icon";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { MoodQuickAccess } from "@/components/modules/humor/mood-quick-access";
import { PanicButton } from "@/components/layout/panic-button";
import { AiProviderSettings } from "@/components/layout/ai-provider-settings";
import { SettingsModal } from "@/components/layout/settings-modal";
import { ModuleRouter } from "@/components/layout/module-router";
import { KeyboardShortcuts } from "@/components/layout/keyboard-shortcuts";
import { CommandPalette } from "@/components/layout/command-palette";
import { QuickCaptureModal } from "@/components/layout/quick-capture-modal";
import { AssistantChatModal } from "@/components/layout/assistant-chat-modal";
import { AchievementMonitor } from "@/components/modules/dashboard/achievement-monitor";
import { LiveClock } from "@/components/cyber/live-clock";
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";
import { SoundToggle } from "@/lib/sounds";
import { playSound } from "@/lib/sounds";
import { useUIStore } from "@/store/ui";
import { useSettingsStore } from "@/store/settings";
import { useNotificationStore } from "@/store/notifications";
import { NotificationPanel } from "@/components/layout/notification-panel";
import { useEffect } from "react";

/**
 * AppShell — cyberpunk life-OS shell.
 *
 * Layout:
 *   ┌──────────────────────────────────────────────────┐
 *   │ HEADER: logo · [TOP MODULE MENU] · panic · mood  │  sticky
 *   ├──────────────────────────────────────────────────┤
 *   │ MAIN: module router (animated)                   │
 *   ├──────────────────────────────────────────────────┤
 *   │ FOOTER (sticky bottom)                            │
 *   └──────────────────────────────────────────────────┘
 *
 * The module navigation is a HORIZONTAL TOP MENU bar (per user spec),
 * not a sidebar. On small screens it scrolls horizontally.
 */
export function AppShell() {
  const activeModule = useNavStore((s) => s.activeModule);
  const setModule = useNavStore((s) => s.setModule);
  const sidebarOpen = useNavStore((s) => s.sidebarOpen);
  const setSidebarOpen = useNavStore((s) => s.setSidebarOpen);

  const active = MODULE_MAP[activeModule];
  const setPaletteOpen = useUIStore((s) => s.setPaletteOpen);

  // Sync the user's reduce-motion preference to a body class so CSS animations
  // are neutralized globally (framer-motion handled per-component).
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.classList.toggle("reduce-motion", reduceMotion);
    return () => document.body.classList.remove("reduce-motion");
  }, [reduceMotion]);

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* ===== GLOBAL: keyboard shortcuts + command palette + quick capture + assistant ===== */}
      <KeyboardShortcuts />
      <CommandPalette />
      <AiProviderSettings />
      <SettingsModal />
      <QuickCaptureModal />
      <AssistantChatModal />
      <AchievementMonitor />
      <NotificationPanel />

      {/* ===== HEADER (sticky top) ===== */}
      <header className="sticky top-0 z-40 border-b border-[#b14dff]/20 bg-[#0b0b1c]/85 backdrop-blur-xl">
        {/* Row 1: logo + actions */}
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-3 sm:px-5">
          {/* Logo */}
          <button
            onClick={() => setModule("DASHBOARD")}
            className="group flex shrink-0 items-center gap-2.5"
          >
            <div className="relative grid h-9 w-9 place-items-center rounded-lg border border-[#22e5ff]/50 bg-[#22e5ff]/10 transition-transform group-hover:scale-105">
              <Icon name="Hexagon" size={18} className="text-[#22e5ff]" />
              <span className="absolute inset-0 rounded-lg animate-pulse-glow" />
              {/* corner accents */}
              <span className="pointer-events-none absolute -left-px -top-px h-1.5 w-1.5 border-l border-t border-[#22e5ff]" />
              <span className="pointer-events-none absolute -bottom-px -right-px h-1.5 w-1.5 border-b border-r border-[#22e5ff]" />
            </div>
            <div className="hidden text-left leading-none sm:block">
              <div
                className="glitch font-display text-sm font-extrabold tracking-[0.25em] text-[#22e5ff] text-glow-cyan"
                data-text="LIFE OS"
              >
                LIFE OS
              </div>
              <div className="text-[9px] uppercase tracking-[0.4em] text-[#ff2d95] animate-flicker">
                IA · neural core
              </div>
            </div>
          </button>

          {/* Active module badge (compact, on mobile) */}
          <div
            className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 sm:hidden"
            style={{
              borderColor: `${ACCENT_HEX[active.accent]}55`,
              background: `${ACCENT_HEX[active.accent]}12`,
            }}
          >
            <Icon
              name={active.icon}
              size={12}
              style={{ color: ACCENT_HEX[active.accent] }}
            />
            <span
              className="text-[10px] font-semibold uppercase tracking-[0.15em]"
              style={{ color: ACCENT_HEX[active.accent] }}
            >
              {active.shortLabel}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <LiveClock />
            <AssistantButton />
            <QuickCaptureButton />
            <PaletteHintButton />
            <AiSettingsButton />
            <SettingsButton />
            <NotificationBell />
            <SoundToggle />
            <PanicButton />
            <MoodQuickAccess />
            <ThemeToggle />
          </div>
        </div>

        {/* Row 2: TOP MODULE MENU (horizontal, always visible) */}
        <TopModuleMenu activeModule={activeModule} onSelect={setModule} onOpenDrawer={() => setSidebarOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />

        {/* scanline divider */}
        <div className="h-px w-full bg-gradient-to-r from-transparent via-[#22e5ff]/60 to-transparent" />
      </header>

      {/* Mobile overflow drawer (rare — module bar already scrolls) */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* ===== MAIN ===== */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 overflow-x-hidden px-3 py-4 sm:px-5 lg:py-6">
        <ModuleRouter />
      </main>

      {/* ===== FOOTER (sticky bottom) ===== */}
      <footer className="mt-auto border-t border-[#b14dff]/20 bg-[#0b0b1c]/90 backdrop-blur-xl">
        {/* data stream line */}
        <div className="h-px w-full data-stream opacity-40" />
        {/* ticker bar — flowing data */}
        <div className="overflow-hidden border-b border-[#b14dff]/10 bg-[#0b0b1c]/60">
          <div className="data-ticker py-0.5 text-[9px] font-mono uppercase tracking-[0.3em] text-muted-foreground/60">
            <span className="mx-6 text-[#22e5ff]/70">{"//"} neural_core::online</span>
            <span className="mx-6 text-[#ff2d95]/60">{"//"} modules::7</span>
            <span className="mx-6 text-[#b14dff]/60">{"//"} subsystems::operational</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} integrity::100%</span>
            <span className="mx-6 text-[#ffb627]/60">{"//"} ai::zai_default</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} db::sqlite_local</span>
            <span className="mx-6 text-[#ff3b5c]/50">{"//"} panic::standby</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} sync::realtime</span>
            <span className="mx-6 text-[#ffb627]/70">{"//"} quick_capture::ready</span>
            <span className="mx-6 text-[#b14dff]/60">{"//"} retrospective::7d</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} gamified::on</span>
            <span className="mx-6 text-[#b14dff]/70">{"//"} assistant::neural_chat</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} ai_test::ready</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} dnd::4_modules</span>
            <span className="mx-6 text-[#ff2d95]/60">{"//"} achievements::21</span>
            <span className="mx-6 text-[#b14dff]/70">{"//"} function_calling::on</span>
            <span className="mx-6 text-[#ffb627]/70">{"//"} settings::ctrl_comma</span>
            <span className="mx-6 text-[#ff3b5c]/60">{"//"} alerts::neural</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} command_center::online</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} neural_core::online</span>
            <span className="mx-6 text-[#ff2d95]/60">{"//"} modules::7</span>
            <span className="mx-6 text-[#b14dff]/60">{"//"} subsystems::operational</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} integrity::100%</span>
            <span className="mx-6 text-[#ffb627]/60">{"//"} ai::zai_default</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} db::sqlite_local</span>
            <span className="mx-6 text-[#ff3b5c]/50">{"//"} panic::standby</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} sync::realtime</span>
            <span className="mx-6 text-[#ffb627]/70">{"//"} quick_capture::ready</span>
            <span className="mx-6 text-[#b14dff]/60">{"//"} retrospective::7d</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} gamified::on</span>
            <span className="mx-6 text-[#b14dff]/70">{"//"} assistant::neural_chat</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} ai_test::ready</span>
            <span className="mx-6 text-[#2bff88]/70">{"//"} dnd::4_modules</span>
            <span className="mx-6 text-[#ff2d95]/60">{"//"} achievements::21</span>
            <span className="mx-6 text-[#b14dff]/70">{"//"} function_calling::on</span>
            <span className="mx-6 text-[#ffb627]/70">{"//"} settings::ctrl_comma</span>
            <span className="mx-6 text-[#ff3b5c]/60">{"//"} alerts::neural</span>
            <span className="mx-6 text-[#22e5ff]/70">{"//"} command_center::online</span>
          </div>
        </div>
        <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-2 px-5 py-3 text-[10px] uppercase tracking-[0.25em] text-muted-foreground sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2bff88] opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#2bff88]" />
            </span>
            <span className="text-[#2bff88]">system online</span>
            <span className="text-[#22e5ff]/50">·</span>
            <span>LIFE OS IA v0.8</span>
            <span className="text-[#22e5ff]/50">·</span>
            <span className="hidden sm:inline text-[#b14dff]/70">7 módulos · assistente IA · gamified · notifications</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground/70">
            <Icon name="Cpu" size={10} className="text-[#22e5ff]/60" />
            <span>neural command center · {new Date().getFullYear()}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/**
 * Assistant trigger button — opens the global AI assistant chat modal.
 */
function AssistantButton() {
  const setAssistantOpen = useUIStore((s) => s.setAssistantOpen);
  return (
    <CyberTooltip
      label="Assistente Neural"
      description="Conversa com IA · consulta todos os módulos"
      shortcut="⌘L"
      accent="purple"
    >
      <button
        onClick={() => setAssistantOpen(true)}
        aria-label="Abrir assistente neural"
        className="group relative grid h-10 w-10 place-items-center rounded-lg border border-[#b14dff]/40 bg-[#b14dff]/10 text-[#b14dff] transition-all hover:bg-[#b14dff]/20"
      >
        <Icon name="Bot" size={18} />
        <span className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity group-hover:opacity-100 animate-pulse-glow" />
        <span className="pointer-events-none absolute -right-px -top-px h-1.5 w-1.5 border-r border-t border-[#b14dff]" />
      </button>
    </CyberTooltip>
  );
}

/**
 * Quick Capture trigger button — opens the global AI capture modal.
 * Highlighted with a subtle pulse to invite discovery.
 */
function QuickCaptureButton() {
  const setQuickCaptureOpen = useUIStore((s) => s.setQuickCaptureOpen);
  return (
    <CyberTooltip
      label="Quick Capture"
      description="Captura neural · a IA decide onde guardar"
      shortcut="⌘J"
      accent="green"
    >
      <button
        onClick={() => setQuickCaptureOpen(true)}
        aria-label="Abrir quick capture neural"
        className="group relative grid h-10 w-10 place-items-center rounded-lg border border-[#2bff88]/40 bg-[#2bff88]/10 text-[#2bff88] transition-all hover:bg-[#2bff88]/20"
      >
        <Icon name="Zap" size={18} />
        <span className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity group-hover:opacity-100 animate-pulse-glow" />
        {/* corner tick */}
        <span className="pointer-events-none absolute -right-px -top-px h-1.5 w-1.5 border-r border-t border-[#2bff88]" />
      </button>
    </CyberTooltip>
  );
}

/**
 * AI Provider settings trigger shown in the header action bar.
 */
function AiSettingsButton() {
  const setAiProviderOpen = useUIStore((s) => s.setAiProviderOpen);
  return (
    <CyberTooltip
      label="Provedores de IA"
      description="Configurar OpenAI / Anthropic / ZAI"
      shortcut="I"
      accent="purple"
    >
      <button
        onClick={() => setAiProviderOpen(true)}
        aria-label="Abrir configuração de provedores de IA"
        className="group relative grid h-10 w-10 place-items-center rounded-lg border border-[#b14dff]/40 bg-[#b14dff]/10 text-[#b14dff] transition-all hover:bg-[#b14dff]/20"
      >
        <Icon name="Cpu" size={18} />
        <span className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity group-hover:opacity-100 animate-pulse-glow" />
      </button>
    </CyberTooltip>
  );
}

/**
 * Global settings trigger — opens the unified Settings modal.
 */
function SettingsButton() {
  const setSettingsOpen = useUIStore((s) => s.setSettingsOpen);
  return (
    <CyberTooltip
      label="Configurações"
      description="Preferências globais do sistema"
      shortcut="⌘,"
      accent="purple"
    >
      <button
        onClick={() => setSettingsOpen(true)}
        aria-label="Abrir configurações do sistema"
        className="group relative grid h-10 w-10 place-items-center rounded-lg border border-[#b14dff]/40 bg-[#b14dff]/10 text-[#b14dff] transition-all hover:bg-[#b14dff]/20"
      >
        <Icon name="Settings" size={18} />
        <span className="pointer-events-none absolute inset-0 rounded-lg opacity-0 transition-opacity group-hover:opacity-100 animate-pulse-glow" />
      </button>
    </CyberTooltip>
  );
}

/**
 * Notification Bell — opens the neural alerts panel.
 * Shows a red dot badge with unread count and pulses when there are unread alerts.
 */
function NotificationBell() {
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const togglePanel = useNotificationStore((s) => s.togglePanel);

  return (
    <CyberTooltip
      label="Alertas neurais"
      description="Notificações de tarefas e contas atrasadas"
      shortcut="N"
      accent="cyan"
    >
      <button
        onClick={() => {
          togglePanel();
          if (unreadCount > 0) playSound.open();
          else playSound.click();
        }}
        onMouseEnter={() => playSound.hover()}
        aria-label={`Alertas neurais — ${unreadCount} não lidas`}
        className={`
          group relative grid h-10 w-10 place-items-center rounded-lg border transition-all
          ${unreadCount > 0
            ? "border-[#ff3b5c]/50 bg-[#ff3b5c]/10 text-[#ff3b5c] animate-pulse"
            : "border-[#22e5ff]/30 bg-[#22e5ff]/5 text-[#22e5ff]/70 hover:bg-[#22e5ff]/15 hover:text-[#22e5ff]"
          }
        `}
      >
        <Icon name="Bell" size={18} />
        {/* Unread badge */}
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ff3b5c] px-1 text-[8px] font-bold text-white shadow-[0_0_8px_rgba(255,59,92,0.5)]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
        {/* Corner accent */}
        <span className="pointer-events-none absolute -right-px -top-px h-1.5 w-1.5 border-r border-t border-[#22e5ff]/40" />
        {/* Glow when unread */}
        {unreadCount > 0 && (
          <span className="pointer-events-none absolute inset-0 rounded-lg opacity-50 animate-pulse-glow" />
        )}
      </button>
    </CyberTooltip>
  );
}

/**
 * Compact palette trigger shown in the header action bar.
 * Hidden on very small screens (mobile uses Ctrl+K or the bottom-of-nav button).
 */
function PaletteHintButton() {
  const setPaletteOpen = useUIStore((s) => s.setPaletteOpen);
  return (
    <CyberTooltip
      label="Paleta de comandos"
      description="Buscar e executar ações rápidas"
      shortcut="⌘K"
      accent="cyan"
    >
      <button
        onClick={() => setPaletteOpen(true)}
        aria-label="Abrir paleta de comandos"
        className="hidden h-9 items-center gap-1.5 rounded-lg border border-[#22e5ff]/30 bg-[#22e5ff]/5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#22e5ff]/80 transition-all hover:bg-[#22e5ff]/15 hover:text-[#22e5ff] md:flex"
      >
        <Icon name="Command" size={13} />
        <kbd className="font-mono text-[9px]">⌘K</kbd>
      </button>
    </CyberTooltip>
  );
}

/**
 * Top horizontal module menu.
 * Renders all 7 modules as a horizontally-scrollable tab bar.
 */
function TopModuleMenu({
  activeModule,
  onSelect,
  onOpenDrawer: _onOpenDrawer,
  onOpenPalette,
}: {
  activeModule: ModuleId;
  onSelect: (id: ModuleId) => void;
  onOpenDrawer: () => void;
  onOpenPalette: () => void;
}) {
  return (
    <div className="border-t border-[#b14dff]/10 bg-[#0b0b1c]/40">
      <div className="mx-auto flex max-w-[1600px] items-center gap-1 px-3 sm:px-5">
        {/* scrollable module rail */}
        <nav
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Módulos do sistema"
        >
          {MODULES.map((m) => {
            const isActive = activeModule === m.id;
            const hex = ACCENT_HEX[m.accent];
            return (
              <button
                key={m.id}
                onClick={() => {
                  onSelect(m.id);
                  playSound.navigate();
                }}
                onMouseEnter={() => playSound.hover()}
                className={cn(
                  "group relative flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 transition-all",
                  isActive
                    ? "bg-[#16162e]"
                    : "border-transparent hover:bg-[#16162e]/60"
                )}
                style={{
                  borderColor: isActive ? `${hex}66` : undefined,
                  boxShadow: isActive ? `0 0 14px ${hex}22` : undefined,
                }}
                title={m.description}
              >
                {/* active accent underline */}
                {isActive && (
                  <motion.span
                    layoutId="topmenu-underline"
                    className="absolute inset-x-1 -bottom-0.5 h-0.5 rounded-full"
                    style={{ background: hex, boxShadow: `0 0 8px ${hex}` }}
                  />
                )}
                <span
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-all"
                  style={{
                    borderColor: isActive ? `${hex}88` : `${hex}33`,
                    background: isActive ? `${hex}1a` : `${hex}0a`,
                    color: hex,
                  }}
                >
                  <Icon name={m.icon} size={13} />
                </span>
                <span
                  className="hidden text-xs font-semibold uppercase tracking-[0.12em] sm:inline"
                  style={{ color: isActive ? hex : undefined }}
                >
                  {m.label}
                </span>
                <span
                  className="text-[10px] font-semibold uppercase tracking-[0.12em] sm:hidden"
                  style={{ color: isActive ? hex : undefined }}
                >
                  {m.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* palette trigger button — visible on all screens */}
        <button
          onClick={onOpenPalette}
          className="hidden shrink-0 items-center gap-1.5 rounded-md border border-[#22e5ff]/30 bg-[#22e5ff]/5 px-2 py-1 text-[9px] uppercase tracking-wider text-[#22e5ff]/80 transition-colors hover:bg-[#22e5ff]/15 hover:text-[#22e5ff] sm:flex"
          aria-label="Abrir paleta de comandos"
          title="Paleta de comandos — Ctrl+K"
        >
          <Icon name="Command" size={11} />
          <kbd className="font-mono">⌘K</kbd>
        </button>
      </div>
    </div>
  );
}
