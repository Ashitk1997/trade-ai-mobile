import { apiFetch } from '@/lib/api';
import type { NotificationFeed } from '@/lib/notifications';

export async function markNotificationIdsRead(token: string, ids: string[]): Promise<void> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return;
  await apiFetch('/notifications/read', {
    token,
    method: 'POST',
    skipLoader: true,
    body: JSON.stringify({ ids: unique }),
  });
}

export async function loadNotificationFeed(
  token: string,
  limit = 60,
): Promise<NotificationFeed> {
  return apiFetch<NotificationFeed>(`/notifications/feed?limit=${limit}`, { token, skipLoader: true });
}

/** Mark unread error/warn in feed, then return fresh feed with updated count. */
export async function markFeedAttentionRead(
  token: string,
  feed: NotificationFeed,
): Promise<NotificationFeed> {
  const unreadIds = feed.items
    .filter((row) => (row.kind === 'error' || row.kind === 'warn') && !row.read)
    .map((row) => row.id);
  if (unreadIds.length === 0) return feed;
  await markNotificationIdsRead(token, unreadIds);
  return loadNotificationFeed(token, feed.items.length || 60);
}