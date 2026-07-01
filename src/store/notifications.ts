"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface Notification {
  id: string;
  type: "overdue_task" | "overdue_bill" | "streak_warning" | "mood_reminder";
  title: string;
  description: string;
  moduleTarget: string; // module ID to navigate to
  accent: string; // hex color
  createdAt: number;
  read: boolean;
}

interface NotificationStore {
  notifications: Notification[];
  unreadCount: number;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  togglePanel: () => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  dismiss: (id: string) => void;
  setNotifications: (n: Notification[]) => void;
}

export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set, get) => ({
      notifications: [],
      unreadCount: 0,
      panelOpen: false,
      setPanelOpen: (open) => set({ panelOpen: open }),
      togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),
      markRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
          unreadCount: s.notifications.filter((n) => !n.read && n.id !== id)
            .length,
        })),
      markAllRead: () =>
        set((s) => ({
          notifications: s.notifications.map((n) => ({ ...n, read: true })),
          unreadCount: 0,
        })),
      dismiss: (id) =>
        set((s) => ({
          notifications: s.notifications.filter((n) => n.id !== id),
          unreadCount: s.notifications.filter((n) => !n.read && n.id !== id)
            .length,
        })),
      setNotifications: (n) =>
        set({
          notifications: n,
          unreadCount: n.filter((x) => !x.read).length,
        }),
    }),
    {
      name: "lifeos-notifications",
      // don't persist open state
      partialize: (state) => ({
        notifications: state.notifications,
        unreadCount: state.unreadCount,
      }),
    }
  )
);
