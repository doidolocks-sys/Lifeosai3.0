"use client";

import { useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNotificationStore } from "@/store/notifications";
import { useNavStore } from "@/store/nav";
import { useNotifications } from "@/hooks/use-notifications";
import { Icon } from "@/components/cyber/icon";
import { playSound } from "@/lib/sounds";
import type { ModuleId } from "@/lib/modules";
import type { Notification } from "@/store/notifications";

/** Format timestamp to relative time string */
function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "agora";
  if (mins < 60) return `${mins}min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

/** Map notification type to lucide icon name */
function typeIcon(type: Notification["type"]): string {
  switch (type) {
    case "overdue_task":
      return "AlertTriangle";
    case "overdue_bill":
      return "Receipt";
    case "mood_reminder":
      return "Heart";
    case "streak_warning":
      return "Flame";
    default:
      return "Bell";
  }
}

/**
 * NotificationPanel — cyberpunk dropdown panel for neural alerts.
 *
 * Renders as a fixed overlay anchored below the bell button.
 * Includes: header with unread count, mark-all-read, scrollable list,
 * dismiss/mark-read per item, and empty state.
 */
export function NotificationPanel() {
  const panelOpen = useNotificationStore((s) => s.panelOpen);
  const setPanelOpen = useNotificationStore((s) => s.setPanelOpen);
  const notifications = useNotificationStore((s) => s.notifications);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const dismiss = useNotificationStore((s) => s.dismiss);
  const setModule = useNavStore((s) => s.setModule);

  // Auto-fetch notifications
  useNotifications();

  const panelRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    if (!panelOpen) return;
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    }
    // Delay to avoid the opening click
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClick);
    }, 50);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [panelOpen, setPanelOpen]);

  // Close on Escape
  useEffect(() => {
    if (!panelOpen) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPanelOpen(false);
      }
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [panelOpen, setPanelOpen]);

  function handleNotificationClick(n: Notification) {
    markRead(n.id);
    setModule(n.moduleTarget as ModuleId);
    setPanelOpen(false);
    playSound.navigate();
  }

  return (
    <AnimatePresence>
      {panelOpen && (
        <>
          {/* Backdrop overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] lg:hidden"
            onClick={() => setPanelOpen(false)}
          />

          {/* Panel */}
          <motion.div
            ref={panelRef}
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed right-3 top-[108px] z-50 w-80 sm:w-96 rounded-xl border border-[#22e5ff]/30 bg-[#0b0b1c]/95 backdrop-blur-xl shadow-[0_0_40px_rgba(34,229,255,0.08),0_20px_60px_rgba(0,0,0,0.7)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#22e5ff]/15 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="font-display text-xs font-extrabold tracking-[0.2em] text-[#22e5ff] text-glow-cyan">
                  ALERTAS NEURAIS
                </span>
                {unreadCount > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#ff3b5c]/20 px-1.5 text-[10px] font-bold text-[#ff3b5c] border border-[#ff3b5c]/30">
                    {unreadCount}
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={() => {
                    markAllRead();
                    playSound.toggle();
                  }}
                  className="text-[10px] font-mono uppercase tracking-wider text-[#22e5ff]/70 transition-colors hover:text-[#22e5ff]"
                >
                  Marcar todas lidas
                </button>
              )}
            </div>

            {/* Notification list */}
            <div className="max-h-[70vh] overflow-y-auto px-2 py-2 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#22e5ff]/20">
              {notifications.length === 0 ? (
                /* Empty state */
                <div className="flex flex-col items-center gap-3 py-10 text-center">
                  <div className="grid h-14 w-14 place-items-center rounded-full border border-[#2bff88]/30 bg-[#2bff88]/10">
                    <Icon name="CheckCircle2" size={28} className="text-[#2bff88]" />
                  </div>
                  <div>
                    <p className="font-display text-xs font-bold tracking-[0.15em] text-[#2bff88]">
                      Nenhum alerta ativo
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Sistema em dia — todas as tarefas e contas estão atualizadas
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {notifications.map((n) => (
                    <NotificationItem
                      key={n.id}
                      notification={n}
                      onClick={() => handleNotificationClick(n)}
                      onDismiss={() => {
                        dismiss(n.id);
                        playSound.click();
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-[#22e5ff]/10 px-4 py-2">
              <div className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-[0.2em] text-muted-foreground/50">
                <span className="h-1 w-1 rounded-full bg-[#22e5ff]/40" />
                <span>atualização automática a cada 60s</span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/**
 * Individual notification item inside the panel.
 */
function NotificationItem({
  notification,
  onClick,
  onDismiss,
}: {
  notification: Notification;
  onClick: () => void;
  onDismiss: () => void;
}) {
  const accent = notification.accent;
  const isUnread = !notification.read;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={{ duration: 0.2 }}
      className="group relative"
    >
      <div
        onClick={onClick}
        className={`
          relative flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-all
          ${
            isUnread
              ? "border-opacity-40 bg-opacity-20 hover:bg-opacity-30"
              : "border-[#b14dff]/10 bg-transparent hover:bg-[#16162e]/40 opacity-60 hover:opacity-80"
          }
        `}
        style={{
          borderLeftWidth: "3px",
          borderLeftColor: accent,
          borderColor: isUnread ? `${accent}44` : `${accent}15`,
          backgroundColor: isUnread ? `${accent}0a` : undefined,
          boxShadow: isUnread ? `0 0 12px ${accent}10, inset 0 0 12px ${accent}05` : undefined,
        }}
      >
        {/* Icon */}
        <div
          className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border"
          style={{
            borderColor: `${accent}44`,
            background: `${accent}12`,
            color: accent,
          }}
        >
          <Icon name={typeIcon(notification.type)} size={14} />
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p
              className={`text-xs font-semibold leading-tight ${
                isUnread ? "text-foreground" : "text-foreground/70"
              }`}
            >
              {notification.title}
            </p>
            <span className="shrink-0 text-[9px] font-mono text-muted-foreground/60">
              {timeAgo(notification.createdAt)}
            </span>
          </div>
          <p
            className={`mt-0.5 text-[11px] leading-snug ${
              isUnread ? "text-muted-foreground" : "text-muted-foreground/50"
            }`}
          >
            {notification.description}
          </p>
          {/* Module target tag */}
          <div className="mt-1.5 flex items-center gap-1">
            <span
              className="inline-flex items-center gap-1 rounded border px-1.5 py-px text-[9px] font-mono font-semibold uppercase tracking-wider"
              style={{
                borderColor: `${accent}33`,
                background: `${accent}0a`,
                color: accent,
              }}
            >
              <Icon name="ArrowRight" size={8} />
              {notification.moduleTarget}
            </span>
          </div>
        </div>

        {/* Dismiss button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded border border-transparent text-muted-foreground/30 transition-all hover:border-[#ff3b5c]/30 hover:bg-[#ff3b5c]/10 hover:text-[#ff3b5c]"
          aria-label="Descartar alerta"
        >
          <Icon name="X" size={10} />
        </button>

        {/* Unread indicator dot */}
        {isUnread && (
          <span
            className="absolute left-[-1px] top-1/2 -translate-y-1/2 h-2 w-2 rounded-full"
            style={{
              background: accent,
              boxShadow: `0 0 8px ${accent}`,
            }}
          />
        )}
      </div>
    </motion.div>
  );
}
