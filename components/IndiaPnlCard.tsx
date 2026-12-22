import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { alpha } from '@/components/IndiaUi';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { indiaFetch, type IndiaPositions } from '@/lib/india-auto-trade';
import { setMarket, useMarketMode } from '@/lib/market-choice';

const LIVE_MS = 5_000;
const IDLE_MS = 30_000;

/**
 * Today's India P&L on the Home tab (net after estimated brokerage, paper and live together), next to the forex box.
 * Rupees, so it is never added to the forex P/L. Tapping it opens the Positions tab on India.
 * Shown with an India plan (useMarketMode).
 */
export function IndiaPnlCard() {
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const show = useMarketMode() !== 'forex';
  const [data, setData] = useState<IndiaPositions | null>(null);
  const [error, setError] = useState('');
  const hasOpen = useRef(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const next = await indiaFetch<IndiaPositions>('positions', token);
      hasOpen.current = next.open.length > 0;
      setData(next);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load India P&L.');
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      if (!show) return undefined;
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const poll = async () => {
        await load();
        if (active) timer = setTimeout(() => void poll(), hasOpen.current ? LIVE_MS : IDLE_MS);
      };
      void poll();
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [load, show]),
  );

  if (!show) return null;
  const day = data?.summary.day;
  const net = day?.netPnl ?? 0;
  const up = net >= 0;
  const pnlColor = up ? colors.accent : colors.danger;
  const open = data?.open.length ?? 0;
  const closed = data?.closed.length ?? 0;
  const money = (value?: number) => (value === undefined
    ? '—' : value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const signed = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : '+'}₹${money(Math.abs(value))}`);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="India positions"
      onPress={() => {
        setMarket('india');
        router.navigate('/(tabs)/positions');
      }}
      style={[styles.hero, { backgroundColor: colors.panel, borderColor: alpha(pnlColor, 0.35) }]}
    >
      <View style={[styles.glowA, { backgroundColor: alpha(pnlColor, 0.14) }]} />
      <View style={[styles.glowB, { backgroundColor: alpha(colors.accent, 0.07) }]} />
      <View style={styles.labelRow}>
        <Text style={[styles.heroLabel, { color: colors.muted }]}>{open ? 'LIVE · ' : ''}INDIA · TODAY&apos;S NET P&amp;L</Text>
        <Text style={[styles.link, { color: colors.accent }]}>Positions ›</Text>
      </View>
      <View style={styles.heroRow}>
        <Text style={[styles.heroValue, { color: pnlColor }]} numberOfLines={1} adjustsFontSizeToFit>{signed(day ? net : 0)}</Text>
      </View>
      {day ? (
        <View style={[styles.pctChip, { backgroundColor: alpha(pnlColor, 0.14) }]}>
          <Text style={[styles.pctText, { color: pnlColor }]}>{open} open · {closed} closed today</Text>
        </View>
      ) : null}
      <View style={[styles.heroSplit, { borderTopColor: alpha(colors.line, 0.9) }]}>
        <View style={styles.flex}>
          <Text style={[styles.splitLabel, { color: colors.quiet }]}>Gross</Text>
          <Text style={[styles.splitValue, { color: colors.text }]}>{signed(day?.pnl)}</Text>
        </View>
        <View style={[styles.splitDivider, { backgroundColor: colors.line }]} />
        <View style={styles.flex}>
          <Text style={[styles.splitLabel, { color: colors.quiet }]}>Brokerage & taxes</Text>
          <Text style={[styles.splitValue, { color: colors.text }]}>{day ? `−₹${money(day.charges)}` : '—'}</Text>
        </View>
      </View>
      {error && !day ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      {!data && !error ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Same as the forex box on the Home tab (dashboard.tsx), so the two read as a pair.
  flex: { flex: 1, minWidth: 0 },
  hero: { overflow: 'hidden', padding: 20, borderRadius: 20, borderWidth: 1, gap: 6 },
  glowA: { position: 'absolute', width: 260, height: 260, borderRadius: 130, top: -140, right: -90 },
  glowB: { position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -120, left: -70 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, flexShrink: 1 },
  link: { fontSize: 12, fontWeight: '700' },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  heroValue: { fontSize: 38, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'], flexShrink: 1 },
  pctChip: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  pctText: { fontSize: 11, fontWeight: '700' },
  heroSplit: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 14, borderTopWidth: 1 },
  splitDivider: { width: 1, height: 30, marginHorizontal: 14 },
  splitLabel: { fontSize: 11, fontWeight: '600' },
  splitValue: { fontSize: 17, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  error: { fontSize: 12 },
  loader: { marginTop: 8 },
});
