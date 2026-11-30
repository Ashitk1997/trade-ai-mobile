export type NotificationKind = 'error' | 'warn' | 'info' | 'success';

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  source: string;
  title: string;
  body: string;
  at: string;
  href?: string;
  read?: boolean;
};

export type NotificationFeed = {
  items: NotificationItem[];
  unreadCount: number;
  fetchedAt: string;
};

export function formatNotificationWhen(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const diffMs = Date.now() - at.getTime();
  if (diffMs < 60_000) return 'Just now';
  if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}m ago`;
  if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)}h ago`;
  return at.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}