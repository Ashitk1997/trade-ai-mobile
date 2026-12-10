import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

type Row = {
  id: string;
  name: string;
  direction?: string;
  config?: { enabled?: boolean; symbol?: string; timeframe?: string };
  performance?: { totalSignals?: number; totalTrades?: number; wins?: number };
};

type UpstoxStatus = { connected?: boolean; profileName?: string; lastError?: string };

export default function IndiaCandlestickStrategiesScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [combined, setCombined] = useState<Record<string, number> | null>(null);
  const [upstox, setUpstox] = useState<UpstoxStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const overview = await apiFetch<{
        upstox?: UpstoxStatus;
        strategies?: Row[];
        combined?: Record<string, number>;
      }>('/india-candlestick-strategies/overview', { token });
      setUpstox(overview.upstox ?? null);
      setRows(Array.isArray(overview.strategies) ? overview.strategies : []);
      setCombined(overview.combined ?? null);
    } catch {
      setError('Could not load India candlestick strategies.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <Stack.Screen options={{ title: 'India candlestick' }} />
      <Screen scroll>
        <Eyebrow>NSE · UPSTOX</Eyebrow>
        <Title>India candlestick suite</Title>
        <Hint>Upstox data · NSE 9:15–15:30 IST · Telegram alerts only (no MT5).</Hint>

        <Card>
          <Text style={styles.statLabel}>Upstox</Text>
          <Text style={styles.meta}>
            {upstox?.connected
              ? `Connected · ${upstox.profileName ?? ''}`
              : upstox?.lastError ?? 'Set UPSTOX_ANALYTICS_TOKEN in API .env and restart'}
          </Text>
          <Hint>Token is configured on the API server only (not in the mobile app).</Hint>
        </Card>

        {loading ? <ActivityIndicator style={{ marginVertical: 16 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {combined ? (
          <Card>
            <Text style={styles.statLabel}>Combined</Text>
            <Text style={styles.stat}>
              Signals {combined.totalSignals ?? 0} · Wins {combined.wins ?? 0}
            </Text>
          </Card>
        ) : null}

        {rows.map((row) => (
          <Pressable
            key={row.id}
            onPress={() => router.push(`/(menu)/india-candlestick-strategy?id=${row.id}`)}
          >
            <Card>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{row.name}</Text>
                <Text style={[styles.badge, row.config?.enabled ? styles.badgeOn : styles.badgeOff]}>
                  {row.config?.enabled ? 'ON' : 'OFF'}
                </Text>
              </View>
              <Text style={styles.meta}>
                {row.direction ?? '—'} · {row.config?.symbol ?? 'NIFTY'} · {row.config?.timeframe ?? '15M'}
              </Text>
              <Text style={styles.stat}>
                Signals {row.performance?.totalSignals ?? 0} · Wins {row.performance?.wins ?? 0}
              </Text>
            </Card>
          </Pressable>
        ))}
      </Screen>
    </>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
    badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    badgeOn: { backgroundColor: colors.mintDim, color: colors.mint },
    badgeOff: { backgroundColor: colors.border, color: colors.muted },
    meta: { color: colors.muted, marginTop: 6, fontSize: 13 },
    stat: { color: colors.text, marginTop: 8, fontSize: 13 },
    statLabel: { color: colors.muted, fontSize: 11, textTransform: 'uppercase' },
    error: { color: colors.danger, marginVertical: 8 },
  });
}