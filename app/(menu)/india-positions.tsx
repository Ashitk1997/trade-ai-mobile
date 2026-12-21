import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { alpha, Badge, EmptyBox, HeroCard, Kicker, SectionTitle, StatTile } from '@/components/IndiaUi';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import {
  indiaFetch, istTime, rupees, type IndiaPosition, type IndiaPositions, type PositionFilter,
} from '@/lib/india-auto-trade';

/** The engine prices open trades every second; with nothing open, a slower refresh is enough. */
const LIVE_MS = 1_000;
const IDLE_MS = 3_000;
const FILTERS: Array<{ id: PositionFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'PAPER', label: 'Paper' },
  { id: 'LIVE', label: 'Live' },
];

type Which = 'PROFIT' | 'LOSS';

const pnlOf = (row: IndiaPosition) => row.pnl ?? 0;
const matches = (row: { mode: string }, filter: PositionFilter) => filter === 'ALL' || row.mode === filter;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const signedPts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)} pts`);
const clockText = (at: Date) => at.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Indian market → Positions: every open India trade with its profit or loss now, and close-all buttons. */
export default function IndiaPositionsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const [data, setData] = useState<IndiaPositions | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<PositionFilter>('ALL');
  const [confirm, setConfirm] = useState<Which | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  /** Read by the poll loop, so it can speed up as soon as a position opens. */
  const hasOpen = useRef(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const next = await indiaFetch<IndiaPositions>('positions', token);
      hasOpen.current = next.open.length > 0;
      setData(next);
      setUpdatedAt(new Date());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India positions.');
    }
  }, [token]);

  // Poll only while this screen is in front. The next call starts after the previous one ends.
  useFocusEffect(
    useCallback(() => {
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
    }, [load]),
  );

  const open = useMemo(() => (data?.open ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const waiting = useMemo(() => (data?.waiting ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const ready = open.filter((row) => !row.closing);
  const profitable = ready.filter((row) => pnlOf(row) > 0);
  const losing = ready.filter((row) => pnlOf(row) < 0);
  const total = Math.round(open.reduce((sum, row) => sum + pnlOf(row), 0) * 100) / 100;
  const toneOf = (value: number) => ({ color: value > 0 ? colors.accent : value < 0 ? colors.danger : colors.text });

  async function run(task: () => Promise<string>) {
    if (!token) return;
    setBusy(true);
    setActionError('');
    try {
      setNotice(await task());
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not close.');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const closeOne = (row: IndiaPosition) => run(async () => {
    await indiaFetch(`trades/${row.id}/close`, token!, 'POST');
    return `Closing ${row.contract} at the next price.`;
  });

  const closeAll = (which: Which) => run(async () => {
    const result = await indiaFetch<{ closing: number }>('positions/close', token!, 'POST', { which, mode: filter });
    const word = which === 'PROFIT' ? 'profitable' : 'losing';
    return result.closing
      ? `Closing ${result.closing} ${word} ${result.closing === 1 ? 'position' : 'positions'} at the next price.`
      : `No ${word} position to close.`;
  });

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!data) {
    return (
      <Screen>
        {loadError ? <Text style={styles.error}>{loadError}</Text> : <ActivityIndicator color={colors.accent} style={styles.spinner} />}
      </Screen>
    );
  }

  const pending = confirm === 'PROFIT' ? profitable : losing;
  const pendingLive = pending.filter((row) => row.mode === 'LIVE').length;

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {loadError ? <Text style={styles.error}>{loadError} Showing the last known data.</Text> : null}
      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <HeroCard>
        <Kicker live={open.length > 0}>{`${open.length ? 'LIVE · ' : ''}OPEN P&L${filter === 'ALL' ? '' : ` · ${filter}`}`}</Kicker>
        <LivePnl value={total} style={styles.total} />
        <Text style={styles.muted}>
          {open.length} open · {waiting.length} waiting{updatedAt ? ` · updated ${clockText(updatedAt)}` : ''}
        </Text>
        <View style={styles.tiles}>
          <StatTile label="Profitable" value={String(profitable.length)} valueStyle={{ color: colors.accent }} />
          <StatTile label="Losing" value={String(losing.length)} valueStyle={{ color: colors.danger }} />
        </View>
        <View style={styles.tiles}>
          <StatTile label="Paper P&L" value={rupees(data.summary.paperPnl)} valueStyle={toneOf(data.summary.paperPnl)} />
          <StatTile label="Live P&L" value={rupees(data.summary.livePnl)} valueStyle={toneOf(data.summary.livePnl)} />
        </View>
      </HeroCard>

      <View style={styles.filter}>
        {FILTERS.map((item) => {
          const on = filter === item.id;
          return (
            <Pressable
              key={item.id} accessibilityRole="tab" accessibilityState={{ selected: on }}
              onPress={() => setFilter(item.id)} style={[styles.filterItem, on && styles.filterOn]}
            >
              <Text style={[styles.filterText, on && styles.filterTextOn]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <CloseButton
        label="Close all profitable positions" count={profitable.length} color={colors.accent}
        icon={{ ios: 'arrow.up.right', android: 'trending_up', web: 'trending_up' }}
        disabled={busy || !profitable.length} onPress={() => setConfirm('PROFIT')}
      />
      <CloseButton
        label="Close all losing positions" count={losing.length} color={colors.danger}
        icon={{ ios: 'arrow.down.right', android: 'trending_down', web: 'trending_down' }}
        disabled={busy || !losing.length} onPress={() => setConfirm('LOSS')}
      />

      <SectionTitle title="Open positions" count={open.length} />
      {open.length === 0 ? (
        <>
          <EmptyBox>{`No open India position${filter === 'ALL' ? '' : ` on ${filter.toLowerCase()}`}.`}</EmptyBox>
          <PrimaryButton label="Open auto trade" variant="ghost" onPress={() => router.push('/(menu)/india-auto-trade')} />
        </>
      ) : (
        open.map((row) => {
          const pnl = pnlOf(row);
          const edge = pnl > 0 ? colors.accent : pnl < 0 ? colors.danger : colors.line;
          return (
            <View key={row.id} style={[styles.row, { borderLeftColor: edge }]}>
              <View style={styles.rowTop}>
                <View style={styles.rowName}>
                  <Text style={[styles.contract, { color: row.contract.endsWith('PE') ? colors.danger : colors.accent }]}>{row.contract}</Text>
                  <Badge label={row.mode} tone={row.mode === 'LIVE' ? 'warn' : 'neutral'} />
                </View>
                <LivePnl value={row.pnl} style={styles.pnl} />
              </View>
              <Text style={styles.muted}>{row.strategyName} · {row.timeframe}m · {istTime(row.entryAt)}</Text>
              <View style={styles.facts}>
                <Fact label="Buy → Now" value={`₹${num(row.entryPrice)} → ₹${num(row.lastPrice)}`} />
                <Fact label="Points" value={signedPts(row.points)} color={toneOf(row.points ?? 0).color} />
                <Fact label="Qty" value={`${row.lots} ${row.lots === 1 ? 'lot' : 'lots'} · ${row.quantity ?? '—'}`} />
              </View>
              <Text style={styles.levels}>
                Index SL {num(row.target1Done ? row.spotEntry : row.spotStop)}{row.target1Done ? ' (cost)' : ''} · TP {num(row.spotTarget)} · Now {num(row.lastSpot)}
              </Text>
              {row.liveError ? <Text style={styles.error}>{row.liveError}</Text> : null}
              <Pressable
                accessibilityRole="button" accessibilityLabel={`Close ${row.contract}`}
                disabled={busy || row.closing} onPress={() => void closeOne(row)}
                style={({ pressed }) => [styles.closeOne, (busy || row.closing) && styles.disabled, pressed && styles.pressed]}
              >
                <Text style={styles.closeOneText}>{row.closing ? 'Closing…' : 'Close'}</Text>
              </Pressable>
            </View>
          );
        })
      )}

      {waiting.length ? (
        <>
          <SectionTitle title="Waiting for entry" count={waiting.length} />
          <Hint>Not bought yet, so the close buttons leave these alone. Stop a strategy in Auto trade to cancel its setup.</Hint>
          {waiting.map((row) => (
            <Card key={row.id}>
              <View style={styles.rowName}>
                <Text style={styles.waitTitle}>{row.underlying} {row.side === 'BUY' ? 'CE' : 'PE'} · {row.strategyName}</Text>
                {row.mode === 'LIVE' ? <Badge label="LIVE" tone="warn" /> : null}
              </View>
              <Text style={styles.muted}>
                {row.entryType === 'LIMIT' ? 'Back to' : row.side === 'BUY' ? 'Above' : 'Below'} {num(row.spotEntry)} · SL {num(row.spotStop)} · TP {num(row.spotTarget)} · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}
              </Text>
            </Card>
          ))}
        </>
      ) : null}

      <ConfirmActionModal
        visible={confirm !== null}
        busy={busy}
        title={confirm === 'PROFIT' ? 'Close all profitable positions?' : 'Close all losing positions?'}
        message={`${pending.length} ${pending.length === 1 ? 'position' : 'positions'} ${confirm === 'PROFIT' ? 'in profit' : 'in loss'} right now will be sold at the next price.${
          pendingLive ? ` ${pendingLive} ${pendingLive === 1 ? 'is a LIVE trade' : 'are LIVE trades'}: real sell orders go to your broker.` : ''
        } The server checks again, so a position that crossed zero meanwhile is left alone.`}
        confirmLabel={confirm === 'PROFIT' ? 'Close profitable' : 'Close losing'}
        onClose={() => setConfirm(null)}
        onConfirm={() => { if (confirm) void closeAll(confirm); }}
      />
    </Screen>
  );
}

/** Rupees that flash green or red for a moment when the value goes up or down. */
function LivePnl({ value, style }: { value?: number; style: StyleProp<TextStyle> }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const last = useRef(value);
  const glow = useRef(new Animated.Value(0)).current;
  const [dir, setDir] = useState<'up' | 'down'>('up');
  useEffect(() => {
    const before = last.current;
    last.current = value;
    if (before === undefined || value === undefined || before === value) return;
    setDir(value > before ? 'up' : 'down');
    glow.setValue(1);
    Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: false }).start();
  }, [glow, value]);
  const flash = dir === 'up' ? colors.accent : colors.danger;
  const color = value === undefined || value === 0 ? colors.text : value > 0 ? colors.accent : colors.danger;
  return (
    <Animated.View
      style={[styles.liveNum, { backgroundColor: glow.interpolate({ inputRange: [0, 1], outputRange: [alpha(flash, 0), alpha(flash, 0.3)] }) }]}
    >
      <Text style={[style, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value === undefined ? '—' : rupees(Math.round(value * 100) / 100)}
      </Text>
    </Animated.View>
  );
}

function CloseButton({ label, count, color, icon, disabled, onPress }: {
  label: string;
  count: number;
  color: string;
  icon: React.ComponentProps<typeof SymbolView>['name'];
  disabled: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [
        styles.bigBtn, { borderColor: alpha(color, 0.5), backgroundColor: alpha(color, 0.12) },
        disabled && styles.disabled, pressed && styles.pressed,
      ]}
    >
      <SymbolView name={icon} tintColor={color} size={18} />
      <Text style={[styles.bigBtnText, { color }]}>{label}</Text>
      <View style={[styles.bigBtnCount, { backgroundColor: alpha(color, 0.2) }]}>
        <Text style={[styles.bigBtnCountText, { color }]}>{count}</Text>
      </View>
    </Pressable>
  );
}

function Fact({ label, value, color }: { label: string; value: string; color?: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, color ? { color } : null]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    spinner: { marginVertical: 24 },
    error: { color: colors.danger, fontSize: 13, marginBottom: 8 },
    notice: { color: colors.accent, fontSize: 13, marginBottom: 8 },
    muted: { color: colors.muted, fontSize: 12 },
    total: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
    liveNum: { alignSelf: 'flex-start', paddingHorizontal: 6, marginHorizontal: -6, marginVertical: 2, borderRadius: 8 },
    tiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
    filter: {
      flexDirection: 'row', gap: 4, padding: 4, marginTop: 14, marginBottom: 10, borderRadius: 12,
      borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel,
    },
    filterItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
    filterOn: { backgroundColor: colors.accentDim },
    filterText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
    filterTextOn: { color: colors.accent, fontWeight: '800' },
    bigBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, marginBottom: 8,
      borderRadius: 14, borderWidth: 1,
    },
    bigBtnText: { flex: 1, fontSize: 14, fontWeight: '800' },
    bigBtnCount: { minWidth: 26, height: 22, paddingHorizontal: 7, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    bigBtnCountText: { fontSize: 12, fontWeight: '800' },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
    row: {
      gap: 6, padding: 14, marginBottom: 10, borderRadius: 14, borderWidth: 1, borderLeftWidth: 3,
      borderColor: colors.line, backgroundColor: colors.panel,
    },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    rowName: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, flexWrap: 'wrap' },
    contract: { fontSize: 15, fontWeight: '800' },
    pnl: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
    facts: { flexDirection: 'row', gap: 8, marginTop: 4 },
    fact: { flex: 1, gap: 2, padding: 8, borderRadius: 10, backgroundColor: alpha(colors.text, 0.04) },
    factLabel: { color: colors.quiet, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
    factValue: { color: colors.text, fontSize: 12, fontWeight: '700' },
    levels: { color: colors.muted, fontSize: 11.5 },
    closeOne: {
      alignSelf: 'flex-end', paddingHorizontal: 16, paddingVertical: 7, marginTop: 4, borderRadius: 9,
      borderWidth: 1, borderColor: colors.line,
    },
    closeOneText: { color: colors.text, fontSize: 13, fontWeight: '700' },
    waitTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  });
}
