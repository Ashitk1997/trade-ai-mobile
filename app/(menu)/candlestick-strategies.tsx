import { router, Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

const IDS = [
  'BULLISH_ENGULFING',
  'MORNING_STAR',
  'HAMMER',
  'BEARISH_ENGULFING',
  'EVENING_STAR',
  'SHOOTING_STAR',
] as const;

type Row = {
  id: string;
  name: string;
  direction?: string;
  config?: { enabled?: boolean; symbol?: string; timeframe?: string };
  performance?: { totalSignals?: number; totalTrades?: number; wins?: number };
};

export default function CandlestickStrategiesScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [combined, setCombined] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const enriched = await Promise.all(
        IDS.map(async (id) => apiFetch<Row>(`/candlestick-strategies/${id}`, { token })),
      );
      setRows(enriched);
      const comb = await apiFetch<{ combined?: Record<string, number> }>(
        '/candlestick-strategies/combined/performance',
        { token },
      );
      setCombined(comb.combined ?? null);
    } catch {
      setError('Could not load candlestick strategies.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <Stack.Screen options={{ title: 'Candlestick strategies' }} />
      <Screen scroll>
        <Eyebrow>PATTERN ENGINES</Eyebrow>
        <Title>Candlestick suite</Title>
        <Hint>Six independent scanners — Telegram alerts, SL buffer by timeframe, swing / RR targets.</Hint>

        {loading ? <ActivityIndicator color={colors.mint} style={{ marginVertical: 16 }} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {combined ? (
          <Card>
            <Text style={styles.statLabel}>Combined</Text>
            <Text style={styles.stat}>
              Signals {combined.totalSignals ?? 0} · Trades {combined.totalTrades ?? 0} · Wins{' '}
              {combined.wins ?? 0}
            </Text>
            <PrimaryButton
              label="Combined performance"
              variant="ghost"
              onPress={() => router.push('/(menu)/candlestick-strategies-combined')}
            />
          </Card>
        ) : null}

        {rows.map((row) => (
          <Pressable key={row.id} onPress={() => router.push(`/(menu)/candlestick-strategy?id=${row.id}`)}>
            <Card>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{row.name}</Text>
                <Text style={[styles.badge, row.config?.enabled ? styles.badgeOn : styles.badgeOff]}>
                  {row.config?.enabled ? 'ON' : 'OFF'}
                </Text>
              </View>
              <Text style={styles.meta}>
                {row.direction ?? '—'} · {row.config?.symbol ?? 'XAUUSD'} · {row.config?.timeframe ?? '15M'}
              </Text>
              <Text style={styles.meta}>
                Signals {row.performance?.totalSignals ?? 0} · Trades {row.performance?.totalTrades ?? 0} · Wins{' '}
                {row.performance?.wins ?? 0}
              </Text>
            </Card>
          </Pressable>
        ))}

        <PrimaryButton label="Refresh" variant="ghost" onPress={() => void load()} />
      </Screen>
    </>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    cardTitle: { color: theme.text, fontSize: 15, fontWeight: '600', flex: 1 },
    badge: { fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, overflow: 'hidden' },
    badgeOn: { color: theme.mint, backgroundColor: theme.mintDim },
    badgeOff: { color: theme.muted, backgroundColor: theme.line },
    meta: { color: theme.muted, fontSize: 12, marginTop: 6 },
    statLabel: { color: theme.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 },
    stat: { color: theme.text, fontSize: 13, marginTop: 6, marginBottom: 8 },
    error: { color: theme.red, marginBottom: 8 },
  });
}