import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { registerFcmPushToken } from '@/lib/push-notifications';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import { describePlanError } from '@/lib/plan-errors';
import { useNotificationUnread } from '@/context/NotificationUnreadContext';
import { formatNotificationWhen, type NotificationFeed, type NotificationItem } from '@/lib/notifications';
import { loadNotificationFeed, markFeedAttentionRead } from '@/lib/notifications-read';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';

function kindColor(kind: NotificationItem['kind'], colors: ThemeColors): string {
  if (kind === 'error') return colors.danger;
  if (kind === 'warn') return '#e8b86d';
  if (kind === 'success') return colors.mint;
  return colors.muted;
}

export default function NotificationsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const { refreshUnread } = useNotificationUnread();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [pushStatus, setPushStatus] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const data = await loadNotificationFeed(token, 60);
      const fresh = await markFeedAttentionRead(token, data);
      setFeed(fresh);
      await refreshUnread();
    } catch (e) {
      setError(describePlanError(e, 'Could not load notifications.'));
    }
  }, [token, refreshUnread]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!token) return;
    void registerFcmPushToken(token).then((r) => {
      setPushStatus(r.ok ? 'Push + sounds active on this device.' : r.message);
    });
  }, [token]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const items = feed?.items ?? [];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <View>
        <Eyebrow>ACTIVITY</Eyebrow>
        <Title>Notifications</Title>
        <Hint>
          {feed
            ? feed.unreadCount > 0
              ? `${feed.unreadCount} need attention — auto-trade, brokers, TG signals.`
              : 'No errors or warnings in this feed.'
            : 'Release APK — push auto-enables after login. Feed येथेच दिसेल.'}
        </Hint>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {pushStatus ? <Text style={styles.pushStatus}>{pushStatus}</Text> : null}
      <Text style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Sound test (tap — plays on device)</Text>
      <View style={styles.soundRow}>
        {(
          [
            ['trade', 'TG trade'],
            ['success', 'Success'],
            ['warn', 'Warn'],
            ['error', 'Error'],
            ['default', 'Default'],
          ] as const
        ).map(([profile, label]) => (
          <Pressable
            key={profile}
            style={[styles.soundChip, { borderColor: colors.line }]}
            disabled={!token}
            onPress={() =>
              void apiFetch<{ ok?: boolean; message?: string }>('/notifications/push/test', {
                token,
                method: 'POST',
                body: JSON.stringify({
                  title: `Sound: ${label}`,
                  body: profile,
                  kind: profile === 'error' ? 'error' : profile === 'warn' ? 'warn' : 'success',
                  soundProfile: profile,
                }),
              }).then((r) => setPushStatus(r.message ?? (r.ok ? 'Test sent.' : 'Failed.')))
            }
          >
            <Text style={{ color: colors.accent, fontSize: 10, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {items.length === 0 && !error ? (
        <Card>
          <Text style={styles.empty}>You&apos;re all caught up.</Text>
        </Card>
      ) : null}

      {items.map((item) => (
        <Card key={item.id}>
          <View style={styles.rowTop}>
            <View style={[styles.kindDot, { backgroundColor: kindColor(item.kind, colors) }]} />
            <Text style={styles.itemTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.when}>{formatNotificationWhen(item.at)}</Text>
          </View>
          <Text style={styles.body}>{item.body}</Text>
          <Text style={styles.source}>{item.source.replace('-', ' ')}</Text>
        </Card>
      ))}

      <Pressable accessibilityRole="button" onPress={() => void onRefresh()} style={styles.refresh}>
        <Text style={styles.refreshText}>Refresh feed</Text>
      </Pressable>
    </Screen>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    error: { color: colors.danger, fontSize: 13, marginBottom: 8 },
    pushStatus: { color: colors.mint, fontSize: 12, marginBottom: 10, marginTop: 4 },
    sub: { fontSize: 12 },
    soundRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    soundChip: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1 },
    empty: { color: colors.muted, fontSize: 14, textAlign: 'center' },
    rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 6 },
    kindDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
    itemTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
    when: { fontSize: 10, color: colors.quiet },
    body: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 6 },
    source: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.4,
      textTransform: 'uppercase',
      color: colors.quiet,
    },
    refresh: { alignSelf: 'center', paddingVertical: 14 },
    refreshText: { color: colors.mint, fontWeight: '700', fontSize: 13 },
  });
}