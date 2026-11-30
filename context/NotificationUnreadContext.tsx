import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { NotificationFeed } from '@/lib/notifications';

type NotificationUnreadContextValue = {
  unread: number;
  refreshUnread: () => Promise<void>;
};

const NotificationUnreadContext = createContext<NotificationUnreadContextValue | null>(null);

export function NotificationUnreadProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (!token) {
      setUnread(0);
      return;
    }
    try {
      const feed = await apiFetch<NotificationFeed>('/notifications/feed?limit=25', {
        token,
        skipLoader: true,
      });
      setUnread(feed.unreadCount);
    } catch {
      /* ignore */
    }
  }, [token]);

  useEffect(() => {
    void refreshUnread();
    const timer = setInterval(() => void refreshUnread(), 60_000);
    return () => clearInterval(timer);
  }, [refreshUnread]);

  const value = useMemo(() => ({ unread, refreshUnread }), [unread, refreshUnread]);

  return (
    <NotificationUnreadContext.Provider value={value}>{children}</NotificationUnreadContext.Provider>
  );
}

export function useNotificationUnread(): NotificationUnreadContextValue {
  const ctx = useContext(NotificationUnreadContext);
  if (!ctx) {
    return {
      unread: 0,
      refreshUnread: async () => undefined,
    };
  }
  return ctx;
}