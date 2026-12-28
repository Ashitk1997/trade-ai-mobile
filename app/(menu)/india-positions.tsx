import { aboutPremium } from '@/lib/ichimoku-options';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { ClosedInsights, ReportActions } from '@/components/IndiaClosedInsights';
import { alpha, Badge, EmptyBox, HeroCard, Kicker, StatTile } from '@/components/IndiaUi';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import {
  indiaFetch, istTime, rupees, type HistoryResult, type IndiaClosedPosition, type IndiaPosition, type IndiaPositionHistory,
  type HighFields, type IndiaPositions, type PositionFilter,
} from '@/lib/india-auto-trade';

/** HIGH figures (best price since the entry). */
const HIGH = '#e7b66c';

/** The engine prices open trades every second; with nothing open, a slower refresh is enough. */
const LIVE_MS = 1_000;
const IDLE_MS = 3_000;
const FILTERS: Array<{ id: PositionFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'PAPER', label: 'Paper' },
  { id: 'LIVE', label: 'Live' },
];

type Which = 'PROFIT' | 'LOSS';
type Tab = 'OPEN' | 'CLOSED' | 'WAITING';

const EXIT_LABEL: Record<string, string> = {
  TARGET: 'Target', STOP_LOSS: 'Stop loss', BREAKEVEN: 'Cost (SL at entry)', TRAILING_STOP: 'Trailing stop',
  SQUARE_OFF: '3:15 square-off', LATE_SQUARE_OFF: 'Late square-off', MANUAL: 'Closed by you', DAILY_LOSS_LIMIT: 'Daily loss limit',
  BROKER_STOP: 'Broker stop', SESSION_END: 'Session end', STOPPED: 'Strategy stopped', PLAN_ENDED: 'Plan ended',
};

const pnlOf = (row: { pnl?: number }) => row.pnl ?? 0;
const money = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`);
const round2 = (value: number) => Math.round(value * 100) / 100;
const sum = <T,>(rows: T[], pick: (row: T) => number | undefined) => round2(rows.reduce((total, row) => total + (pick(row) ?? 0), 0));
const chargesText = (charges?: number, net?: number) => `Brokerage −${charges === undefined ? '—' : rupees(charges)} · Net ${net === undefined ? '—' : rupees(net)}`;
const matches = (row: { mode: string }, filter: PositionFilter) => filter === 'ALL' || row.mode === filter;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const signedPts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)} pts`);
const clockText = (at: Date) => at.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Indian market → Positions, laid out like a broker's: open, closed today and waiting, with capital and charges. */
/** `header`: shown first (the Forex | India switch when this screen is in the Positions tab). */
export default function IndiaPositionsScreen({ header }: { header?: ReactNode } = {}) {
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
  const [tab, setTab] = useState<Tab>('OPEN');
  const [confirm, setConfirm] = useState<Which | null>(null);
  const [cancelAll, setCancelAll] = useState(false);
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
  const closed = useMemo(() => (data?.closed ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const waiting = useMemo(() => (data?.waiting ?? []).filter((row) => matches(row, filter)), [data, filter]);
  const ready = open.filter((row) => !row.closing);
  const profitable = ready.filter((row) => pnlOf(row) > 0);
  const losing = ready.filter((row) => pnlOf(row) < 0);
  // Today = open now + closed today, on the chosen paper/live filter.
  const openPnl = sum(open, (row) => row.pnl);
  const closedPnl = sum(closed, (row) => row.pnl);
  const charges = round2(sum(open, (row) => row.charges) + sum(closed, (row) => row.charges));
  const gross = round2(openPnl + closedPnl);
  const net = round2(gross - charges);
  const capitalInUse = sum(open, (row) => row.capital);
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
      setCancelAll(false);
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

  const cancelOne = (id: string) => run(async () => {
    const result = await indiaFetch<{ cancelled: number; closing: number }>(`trades/${id}/cancel`, token!, 'POST');
    return result.closing ? 'The buy order was already sent: the option is sold as soon as it fills.' : 'Setup cancelled. The strategy keeps looking for the next one.';
  });

  const cancelWaiting = () => run(async () => {
    const result = await indiaFetch<{ cancelled: number; closing: number }>('positions/cancel-waiting', token!, 'POST', { mode: filter });
    return `${result.cancelled} ${result.cancelled === 1 ? 'setup' : 'setups'} cancelled${
      result.closing ? `; ${result.closing} with a buy order already sent will be sold as soon as it fills` : ''}.`;
  });

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!data) {
    return (
      <Screen>
        {header}
        {loadError ? <Text style={styles.error}>{loadError}</Text> : <ActivityIndicator color={colors.accent} style={styles.spinner} />}
      </Screen>
    );
  }

  const pending = confirm === 'PROFIT' ? profitable : losing;
  const pendingLive = pending.filter((row) => row.mode === 'LIVE').length;
  const tabs: Array<{ id: Tab; label: string; count: number }> = [
    { id: 'OPEN', label: 'Open', count: open.length },
    { id: 'CLOSED', label: 'Closed', count: closed.length },
    { id: 'WAITING', label: 'Waiting', count: waiting.length },
  ];

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {header}
      {loadError ? <Text style={styles.error}>{loadError} Showing the last known data.</Text> : null}
      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <HeroCard>
        <Kicker live={open.length > 0}>{`${open.length ? 'LIVE · ' : ''}TODAY'S NET P&L${filter === 'ALL' ? '' : ` · ${filter}`}`}</Kicker>
        <LivePnl value={net} style={styles.total} />
        <Text style={styles.breakup}>
          Gross <Text style={[styles.breakupNum, toneOf(gross)]}>{rupees(gross)}</Text>
          {'  ·  '}Brokerage & taxes <Text style={[styles.breakupNum, { color: colors.danger }]}>−{rupees(charges)}</Text>
        </Text>
        <Text style={styles.muted}>Est. charges at today's rates{updatedAt ? ` · updated ${clockText(updatedAt)}` : ''}</Text>
        <View style={styles.tiles}>
          <StatTile label="Unrealised" value={rupees(openPnl)} valueStyle={toneOf(openPnl)} />
          <StatTile label="Realised" value={rupees(closedPnl)} valueStyle={toneOf(closedPnl)} />
        </View>
        <View style={styles.tiles}>
          <StatTile label="Capital in use" value={money(capitalInUse)} />
          <StatTile label="Profit · Loss" value={`${profitable.length} · ${losing.length}`} />
        </View>
      </HeroCard>

      <View style={styles.tabs}>
        {tabs.map((item) => {
          const on = tab === item.id;
          return (
            <Pressable
              key={item.id} accessibilityRole="tab" accessibilityState={{ selected: on }}
              onPress={() => setTab(item.id)} style={[styles.tab, on && styles.tabOn]}
            >
              <Text style={[styles.tabText, on && styles.tabTextOn]} numberOfLines={1}>{item.label}</Text>
              <View style={[styles.tabCount, on && styles.tabCountOn]}>
                <Text style={[styles.tabCountText, on && styles.tabTextOn]}>{item.count}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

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

      {tab === 'OPEN' ? (
        <>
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
          {open.length === 0 ? <Empty text="No open India position" filter={filter} /> : open.map((row) => {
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
                  <Fact label="Avg → LTP" value={`₹${num(row.entryPrice)} → ₹${num(row.lastPrice)}`} />
                  <Fact label="Capital" value={money(row.capital)} />
                </View>
                <View style={styles.facts}>
                  <Fact label="Points" value={signedPts(row.points)} color={toneOf(row.points ?? 0).color} />
                  <Fact label="Qty" value={`${row.lots} ${row.lots === 1 ? 'lot' : 'lots'} · ${row.quantity ?? '—'}`} />
                </View>
                <HighFacts row={row} />
                <Text style={styles.charges}>{chargesText(row.charges, row.netPnl)}</Text>
                <Text style={styles.levels}>
                  Index SL {num(row.target1Done ? row.spotEntry : row.spotStop)}{row.target1Done ? ' (cost)' : ''}{aboutPremium(row.premiumStop)} · {row.spotTarget === undefined ? 'own exits' : `TP ${num(row.spotTarget)}${aboutPremium(row.premiumTarget)}`} · Now {num(row.lastSpot)}{row.partsSold ? ` · ${row.lotsSold} of ${row.lots} lots sold at ₹${num(row.partsPrice)}` : ''}
                </Text>
                {row.orderText ? <Text style={styles.muted}>{row.orderText}</Text> : null}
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
          })}
        </>
      ) : tab === 'CLOSED' ? (
        <ClosedHistory filter={filter} closedToday={data.summary.closed} token={token} />
      ) : waiting.length === 0 ? <Empty text="No setup waiting for entry" filter={filter} /> : (
        <>
          <CloseButton
            label="Cancel all waiting setups" count={waiting.length} color={colors.danger}
            icon={{ ios: 'xmark.circle', android: 'cancel', web: 'cancel' }}
            disabled={busy} onPress={() => setCancelAll(true)}
          />
          <Hint>Not bought yet. Cancel one or all; the strategy keeps running and looks for the next setup.</Hint>
          {waiting.map((row) => (
            <Card key={row.id}>
              <View style={styles.rowName}>
                <Text style={styles.waitTitle}>{row.underlying} {row.side === 'BUY' ? 'CE' : 'PE'} · {row.strategyName}</Text>
                <Badge label={row.mode} tone={row.mode === 'LIVE' ? 'warn' : 'neutral'} />
              </View>
              <Text style={styles.muted}>
                {row.entryType === 'MARKET' ? 'Now, near' : row.entryType === 'LIMIT' ? 'Back to' : row.side === 'BUY' ? 'Above' : 'Below'} {num(row.spotEntry)} · SL {num(row.spotStop)}{aboutPremium(row.premiumStop)} · {row.spotTarget === undefined ? 'own exits' : `TP ${num(row.spotTarget)}${aboutPremium(row.premiumTarget)}`}
              </Text>
              <View style={styles.facts}>
                <Fact label="Qty" value={`${row.lots} ${row.lots === 1 ? 'lot' : 'lots'}`} />
                <Fact label="Est. premium" value={row.premium === undefined ? '—' : `~₹${num(row.premium)}`} />
                <Fact label="Capital" value={row.capital === undefined ? '—' : `~${money(row.capital)}`} />
              </View>
              {row.orderText ? <Text style={styles.muted}>{row.orderText}</Text> : null}
              {row.liveError ? <Text style={styles.error}>{row.liveError}</Text> : null}
              <Pressable
                accessibilityRole="button" accessibilityLabel={`Cancel ${row.underlying} setup`}
                disabled={busy} onPress={() => void cancelOne(row.id)}
                style={({ pressed }) => [styles.closeOne, busy && styles.disabled, pressed && styles.pressed]}
              >
                <Text style={styles.closeOneText}>Cancel</Text>
              </Pressable>
            </Card>
          ))}
        </>
      )}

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
      <ConfirmActionModal
        visible={cancelAll}
        busy={busy}
        title="Cancel all waiting setups?"
        message={`${waiting.length} ${waiting.length === 1 ? 'setup' : 'setups'} not bought yet${filter === 'ALL' ? '' : ` (${filter.toLowerCase()})`} will be cancelled. Your strategies keep running and look for the next setup. A live buy order already sent is sold as soon as it fills.`}
        confirmLabel="Cancel setups"
        onClose={() => setCancelAll(false)}
        onConfirm={() => void cancelWaiting()}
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

type Range = 'TODAY' | 'YESTERDAY' | 'D7' | 'D30' | 'MONTH' | 'CUSTOM';
const RANGES: Array<{ id: Range; label: string }> = [
  { id: 'TODAY', label: 'Today' },
  { id: 'YESTERDAY', label: 'Yesterday' },
  { id: 'D7', label: '7 days' },
  { id: 'D30', label: '30 days' },
  { id: 'MONTH', label: 'This month' },
  { id: 'CUSTOM', label: 'Custom' },
];
const INDICES = [{ id: '', label: 'All indices' }, { id: 'NIFTY', label: 'NIFTY' }, { id: 'BANKNIFTY', label: 'BANKNIFTY' }, { id: 'SENSEX', label: 'SENSEX' }];
const RESULTS: Array<{ id: HistoryResult; label: string }> = [
  { id: 'ALL', label: 'Profit & loss' }, { id: 'PROFIT', label: 'Profit only' }, { id: 'LOSS', label: 'Loss only' },
];
/** IST calendar day, YYYY-MM-DD. */
const istDay = (at: Date) => {
  const ist = new Date(at.getTime() + 5.5 * 3_600_000);
  return ist.toISOString().slice(0, 10);
};
const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayTitle = (day: string) => {
  const at = new Date(`${day}T00:00:00Z`);
  return `${WEEKDAYS[at.getUTCDay()]}, ${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
};
function rangeDays(range: Range, custom: { from: string; to: string }): { from: string; to: string } {
  const today = istDay(new Date());
  switch (range) {
    case 'YESTERDAY': return { from: shiftDay(today, -1), to: shiftDay(today, -1) };
    case 'D7': return { from: shiftDay(today, -6), to: today };
    case 'D30': return { from: shiftDay(today, -29), to: today };
    case 'MONTH': return { from: `${today.slice(0, 8)}01`, to: today };
    case 'CUSTOM': return custom;
    default: return { from: today, to: today };
  }
}

function Chips<T extends string>({ items, value, onChange }: { items: Array<{ id: T; label: string }>; value: T; onChange: (value: T) => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {items.map((item) => {
        const on = item.id === value;
        return (
          <Pressable
            key={item.id || 'all'} accessibilityRole="button" accessibilityState={{ selected: on }}
            onPress={() => onChange(item.id)} style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One custom-range end, moved a day at a time (no date picker in the app). */
function DayStepper({ label, day, min, max, onChange }: { label: string; day: string; min: string; max: string; onChange: (day: string) => void }) {
  const styles = useThemedStyles(createStyles);
  const step = (days: number) => {
    const next = shiftDay(day, days);
    if (next >= min && next <= max) onChange(next);
  };
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <Pressable accessibilityLabel={`${label} one day earlier`} onPress={() => step(-1)} disabled={day <= min} style={[styles.stepBtn, day <= min && styles.disabled]}>
        <Text style={styles.stepBtnText}>‹</Text>
      </Pressable>
      <Text style={styles.stepperDay}>{dayTitle(day)}</Text>
      <Pressable accessibilityLabel={`${label} one day later`} onPress={() => step(1)} disabled={day >= max} style={[styles.stepBtn, day >= max && styles.disabled]}>
        <Text style={styles.stepBtnText}>›</Text>
      </Pressable>
    </View>
  );
}

/** Closed positions: today by default, or any days of the last year, with filters, totals and days. */
function ClosedHistory({ filter, closedToday, token }: { filter: PositionFilter; closedToday: number; token: string | null }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const today = istDay(new Date());
  const [range, setRange] = useState<Range>('TODAY');
  const [custom, setCustom] = useState({ from: shiftDay(today, -6), to: today });
  const [underlying, setUnderlying] = useState('');
  const [strategyId, setStrategyId] = useState('');
  const [result, setResult] = useState<HistoryResult>('ALL');
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<IndiaPositionHistory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const days = rangeDays(range, custom);
  const params = [`from=${days.from}`, `to=${days.to}`, `mode=${filter}`, `result=${result}`];
  if (underlying) params.push(`underlying=${underlying}`);
  if (strategyId) params.push(`strategyId=${encodeURIComponent(strategyId)}`);
  const reportQuery = params.join('&');
  const key = `${reportQuery}&page=${page}`;

  // Again when a trade closes today (closedToday changes), so Today stays current.
  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    setLoading(true);
    indiaFetch<IndiaPositionHistory>(`positions/history?${key}`, token)
      .then((next) => { if (active) { setHistory(next); setError(''); } })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load the history.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [key, closedToday, token]);

  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setPage(1); };
  const toneOf = (value: number) => ({ color: value > 0 ? colors.accent : value < 0 ? colors.danger : colors.text });
  const rows = history?.rows ?? [];
  const many = days.from !== days.to;
  const strategies = [{ id: '', label: 'All strategies' }, ...(history?.strategies ?? []).map((item) => ({ id: item.id, label: item.name }))];
  const oldest = history?.oldest ?? shiftDay(today, -365);

  return (
    <View style={styles.history}>
      <Chips items={RANGES} value={range} onChange={change(setRange)} />
      {range === 'CUSTOM' ? (
        <View style={styles.custom}>
          <DayStepper label="From" day={custom.from} min={oldest} max={custom.to} onChange={(from) => change(setCustom)({ ...custom, from })} />
          <DayStepper label="To" day={custom.to} min={custom.from} max={today} onChange={(to) => change(setCustom)({ ...custom, to })} />
        </View>
      ) : null}
      <Chips items={INDICES} value={underlying} onChange={change(setUnderlying)} />
      {strategies.length > 2 ? <Chips items={strategies} value={strategyId} onChange={change(setStrategyId)} /> : null}
      <Chips items={RESULTS} value={result} onChange={change(setResult)} />

      <ReportActions query={reportQuery} token={token} disabled={!history || history.total === 0} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {history ? <ClosedInsights history={history} loading={loading} /> : null}

      {!history ? (
        error ? null : <ActivityIndicator color={colors.accent} style={styles.spinner} />
      ) : rows.length === 0 ? (
        <Empty text={range === 'TODAY' ? 'No India position closed today' : 'No closed India position for these filters'} filter={filter} />
      ) : (
        rows.map((row, i) => {
          const total = history.days.find((item) => item.day === row.tradingDay);
          const first = i === 0 || rows[i - 1].tradingDay !== row.tradingDay;
          return (
            <View key={row.id}>
              {many && first ? (
                <View style={styles.dayHead}>
                  <View>
                    <Text style={styles.dayTitle}>{dayTitle(row.tradingDay)}</Text>
                    {total ? <Text style={styles.muted}>{total.trades} {total.trades === 1 ? 'trade' : 'trades'} · {total.wins}W {total.trades - total.wins}L</Text> : null}
                  </View>
                  {total ? (
                    <View style={[styles.dayNet, { backgroundColor: alpha(total.netPnl >= 0 ? colors.accent : colors.danger, 0.14) }]}>
                      <Text style={[styles.summaryNum, toneOf(total.netPnl)]}>{rupees(total.netPnl)}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              <ClosedRow row={row} />
            </View>
          );
        })
      )}

      {history && history.pages > 1 ? (
        <View style={styles.pager}>
          <Pressable disabled={page <= 1 || loading} onPress={() => setPage(page - 1)} style={[styles.pageBtn, (page <= 1 || loading) && styles.disabled]}>
            <Text style={styles.closeOneText}>‹ Newer</Text>
          </Pressable>
          <Text style={styles.muted}>{history.page} / {history.pages}</Text>
          <Pressable disabled={page >= history.pages || loading} onPress={() => setPage(page + 1)} style={[styles.pageBtn, (page >= history.pages || loading) && styles.disabled]}>
            <Text style={styles.closeOneText}>Older ›</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Empty({ text, filter }: { text: string; filter: PositionFilter }) {
  return (
    <>
      <EmptyBox>{`${text}${filter === 'ALL' ? '' : ` on ${filter.toLowerCase()}`}.`}</EmptyBox>
      <PrimaryButton label="Open auto trade" variant="ghost" onPress={() => router.push('/(menu)/india-auto-trade')} />
    </>
  );
}

/** Exit badge colour: target green, stop red, cost amber, the rest neutral. */
function exitTone(reason?: string): 'good' | 'bad' | 'warn' | 'neutral' {
  if (reason === 'TARGET' || reason === 'TRAILING_STOP') return 'good';
  if (reason === 'STOP_LOSS' || reason === 'BROKER_STOP' || reason === 'DAILY_LOSS_LIMIT') return 'bad';
  if (reason === 'BREAKEVEN') return 'warn';
  return 'neutral';
}

function ClosedRow({ row }: { row: IndiaClosedPosition }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const pnl = pnlOf(row);
  const color = pnl > 0 ? colors.accent : pnl < 0 ? colors.danger : colors.text;
  return (
    <View style={[styles.row, { borderLeftColor: pnl > 0 ? colors.accent : pnl < 0 ? colors.danger : colors.line }]}>
      <View style={styles.rowTop}>
        <View style={styles.rowName}>
          <Text style={[styles.contract, { color: row.contract.endsWith('PE') ? colors.danger : colors.accent }]}>{row.contract}</Text>
          <Badge label={row.mode} tone={row.mode === 'LIVE' ? 'warn' : 'neutral'} />
        </View>
        <Text style={[styles.pnl, { color }]}>{row.pnl === undefined ? '—' : rupees(row.pnl)}</Text>
      </View>
      <View style={styles.rowMeta}>
        <Badge label={EXIT_LABEL[row.exitReason ?? ''] ?? row.exitReason ?? '—'} tone={exitTone(row.exitReason)} />
        <Text style={[styles.muted, styles.rowMetaText]} numberOfLines={1}>{row.strategyName} · {row.timeframe}m · {istTime(row.entryAt)} → {istTime(row.exitAt)}</Text>
      </View>
      <View style={styles.facts}>
        <Fact label="Buy → Sell" value={`₹${num(row.entryPrice)} → ₹${num(row.exitPrice)}`} />
        <Fact label="Capital" value={money(row.capital)} />
      </View>
      <View style={styles.facts}>
        <Fact label="Points" value={signedPts(row.points)} color={(row.points ?? 0) > 0 ? colors.accent : (row.points ?? 0) < 0 ? colors.danger : undefined} />
        <Fact label="Qty" value={`${row.lots} ${row.lots === 1 ? 'lot' : 'lots'} · ${row.quantity ?? '—'}`} />
      </View>
      <HighFacts row={row} />
      <Text style={styles.charges}>{chargesText(row.charges, row.netPnl)}{row.target1Done ? ' · TP1 ✓' : row.partsSold ? ` · ${row.lotsSold} of ${row.lots} lots sold at ₹${num(row.partsPrice)}` : ''}</Text>
    </View>
  );
}

/** HIGH: best option price since the entry, its points, and the rupees had the whole quantity been held to it. */
function HighFacts({ row }: { row: HighFields }) {
  const styles = useThemedStyles(createStyles);
  if (row.premiumHigh === undefined) return null;
  return (
    <View style={styles.facts}>
      <Fact label="High" value={`₹${num(row.premiumHigh)} · ${signedPts(row.highPoints)}`} color={HIGH} />
      <Fact label="High P&L" value={row.highPnl === undefined ? '—' : rupees(row.highPnl)} color={HIGH} />
    </View>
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
    breakup: { color: colors.muted, fontSize: 12.5, marginTop: 2, marginBottom: 2 },
    breakupNum: { fontWeight: '800', fontVariant: ['tabular-nums'] },
    charges: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    tabs: {
      flexDirection: 'row', gap: 4, marginTop: 16, borderBottomWidth: 1, borderBottomColor: colors.line,
    },
    tab: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11,
      borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1,
    },
    tabOn: { borderBottomColor: colors.accent },
    tabText: { color: colors.muted, fontSize: 13.5, fontWeight: '700' },
    tabTextOn: { color: colors.accent },
    tabCount: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(colors.text, 0.06) },
    tabCountOn: { backgroundColor: colors.accentDim },
    tabCountText: { color: colors.muted, fontSize: 11, fontWeight: '800' },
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
    history: { gap: 10 },
    chips: { gap: 6, paddingRight: 8 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: colors.line },
    chipOn: { backgroundColor: colors.accentDim, borderColor: alpha(colors.accent, 0.5) },
    chipText: { color: colors.muted, fontSize: 12.5, fontWeight: '700' },
    chipTextOn: { color: colors.accent },
    custom: { gap: 8 },
    stepper: {
      flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 12, borderWidth: 1,
      borderColor: colors.line, backgroundColor: colors.panel,
    },
    stepperLabel: { width: 40, color: colors.quiet, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
    stepperDay: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 13.5, fontWeight: '700' },
    stepBtn: { width: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(colors.text, 0.06) },
    stepBtnText: { color: colors.text, fontSize: 18, fontWeight: '800' },
    summaryNum: { fontWeight: '800', fontVariant: ['tabular-nums'] },
    dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, marginBottom: 6 },
    dayTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    dayNet: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
    rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rowMetaText: { flex: 1 },
    pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
    pageBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9, borderWidth: 1, borderColor: colors.line },
  });
}
