"use client";

import { useQuery } from "@tanstack/react-query";
import { useNotificationStore } from "@/store/notifications";

export function useNotifications() {
  const setNotifications = useNotificationStore((s) => s.setNotifications);

  return useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const res = await fetch("/api/notifications");
      const data = await res.json();
      setNotifications(data.notifications);
      return data;
    },
    refetchInterval: 60000, // refresh every 60s
    staleTime: 30000,
  });
}
