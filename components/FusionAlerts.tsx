import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DayBars, type ResultDay } from '@/components/MyResults';
import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { priceDifferenceToPips } from '@/lib/pip-calculation';

type Status = 'LIVE' | 'TP1' | 'TP2' | 'TP3' | 'SL' | 'NO_DATA';

type FusionAlert = {
  _id?: string;
  symbol?: string;
  timeframe?: string;
  decision?: string;
  createdAt?: string;
  finalScore?: number;
  pulseSummary?: string;
  signalStrategy?: string;
  learnedStrategy?: string;
  entry?: number;
  sl?: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  signalEntry?: number;
  signalSl?: number;
  signalTp1?: number;
  signalTp2?: number;
  signalTp3?: number;
  mt5AutoTradeError?: string;
  /** Highest target reached before the SL; USD on 0.01 lot with the usual spread taken off. */
  result?: { status: Status; open: boolean; usd?: number };
};

type Summary = {
  trades: number; wins: number; losses: number; winRate: number | null; netUsd: number;
  profitFactor: number | null; avgWin: number | null; avgLoss: number | null;
};
type Trade = { alertId: string; ticket: number; accountLogin?: string; volume: number; usd: number; open: boolean };
type Performance = {
  mt5: Summary & { daily: ResultDay[]; openTrades: number; openUsd: number; unsettled: number };
  alerts: Summary & { daily: ResultDay[]; counts: Record<Status, number> };
  withoutQuietHours: { mt5: Summary; alerts: Summary };
  trades: Trade[];
};

const PAGE = 50;
/** Profit and loss as chart fills, as in MyResults. */
const UP = '#22b08a';
const DOWN = '#d6513f';
const RATE = '#5b9be0';
const OUTCOMES: { key: Status; color: string }[] = [
  { key: 'TP3', color: UP }, { key: 'TP2', color: `${UP}b8` }, { key: 'TP1', color: `${UP}75` }, { key: 'SL', color: DOWN },
];

const usd = (value: number) => {
  const text = `$${Math.abs(value).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : text;
};
const rate = (value: number | null) => (value == null ? '—' : `${value}%`);
const toneOf = (value: number | undefined, flat: string) => (!value ? flat : value > 0 ? UP : DOWN);
const price = (symbol: string, value?: number) => {
  if (value == null) return '—';
  if (/XAU|BTC|ETH/.test(symbol)) return value.toFixed(2);
  return value.toFixed(/XAG|JPY/.test(symbol) ? 3 : 5);
};
const strategyName = (alert: FusionAlert) => {
  const name = alert.signalStrategy?.trim() || alert.learnedStrategy?.trim();
  if (name === 'FUSION_BULLISH') return 'Fusion Bullish (T+N+S)';
  if (name === 'FUSION_BEARISH') return 'Fusion Bearish (T+N+S)';
  return name?.replace(/_/g, ' ');
};
const timeText = (iso?: string) => (iso
  ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true }) : '');

/** Real MT5 result, the alerts' own result and the alerts. The website has the same page (fusion-agent-alerts-tab.tsx). */
export function FusionAlerts({ token, version, onScan }: { token: string; version: number; onScan: () => Promise<void> }) {
  const styles = useThemedStyles(createStyles);
  const [days, setDays] = useState(7);
  const [timeframe, setTimeframe] = useState('');
  const [side, setSide] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [alerts, setAlerts] = useState<FusionAlert[]>();
  const [performance, setPerformance] = useState<Performance>();
  const [stale, setStale] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    const query = [days ? `days=${days}` : '', timeframe ? `timeframe=${timeframe}` : '', side ? `side=${side}` : ''].filter(Boolean).join('&');
    const parts = await Promise.allSettled([
      apiFetch<FusionAlert[]>(`/fusion-agent/alerts?limit=${limit}&${query}`, { token, skipLoader: true })
        .then((rows) => { if (mine === latest.current) setAlerts(rows); }),
      apiFetch<Performance>(`/fusion-agent/alerts/performance?${query}`, { token, skipLoader: true })
        .then((data) => { if (mine === latest.current) setPerformance(data); }),
    ]);
    if (mine !== latest.current) return;
    const failed = parts.find((part) => part.status === 'rejected');
    setError(failed ? (failed.reason instanceof Error ? failed.reason.message : 'Load failed') : '');
    setStale(false);
  }, [token, days, timeframe, side, limit]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load, version]);

  const pick = <T,>(set: (value: T) => void) => (value: T) => { setStale(true); setLimit(PAGE); set(value); };
  const tradesByAlert = useMemo(() => {
    const map = new Map<string, Trade[]>();
    for (const trade of performance?.trades ?? []) map.set(trade.alertId, [...(map.get(trade.alertId) ?? []), trade]);
    return map;
  }, [performance]);

  return (
    <View style={styles.page}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        <Chips value={days} onPick={pick(setDays)} options={[[1, 'Today'], [7, '7 days'], [30, '30 days'], [0, 'All']]} />
        <View style={styles.divider} />
        <Chips value={timeframe} onPick={pick(setTimeframe)} options={[['', 'All TF'], ['5m', '5m'], ['15m', '15m']]} />
        <View style={styles.divider} />
        <Chips value={side} onPick={pick(setSide)} options={[['', 'Both'], ['BUY', 'BUY'], ['SELL', 'SELL']]} />
      </ScrollView>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {performance ? <Overview data={performance} stale={stale} /> : error ? null : <ActivityIndicator color={RATE} />}

      <PrimaryButton label="Scan now" variant="ghost" onPress={() => void onScan()} />
      {alerts?.length === 0 ? <Text style={styles.muted}>No alerts for this choice.</Text> : null}
      <View style={[styles.page, stale && styles.stale]}>
        {alerts?.map((alert, i) => <AlertCard key={alert._id ?? i} alert={alert} trades={tradesByAlert.get(alert._id ?? '') ?? []} />)}
      </View>
      {alerts && alerts.length >= limit && limit < 500
        ? <PrimaryButton label="Show more" variant="ghost" onPress={() => setLimit((now) => Math.min(500, now + PAGE))} /> : null}
    </View>
  );
}

function Overview({ data, stale }: { data: Performance; stale: boolean }) {
  const styles = useThemedStyles(createStyles);
  const [chosen, setChosen] = useState<'mt5' | 'alerts'>();
  const { mt5, alerts, withoutQuietHours: calm } = data;
  const source = chosen ?? (mt5.trades ? 'mt5' : 'alerts');
  const daily = data[source].daily;
  const tone = toneOf(mt5.trades ? mt5.netUsd : 0, RATE);
  const counted = OUTCOMES.some(({ key }) => alerts.counts[key] > 0);
  return (
    <View style={[styles.page, stale && styles.stale]}>
      <View style={[styles.hero, { borderColor: `${tone}66`, backgroundColor: `${tone}14` }]}>
        <Text style={styles.label}>Real MT5 P&L</Text>
        <Text style={styles.big} adjustsFontSizeToFit numberOfLines={1}>{mt5.trades ? usd(mt5.netUsd) : '—'}</Text>
        <View style={[styles.stroke, { backgroundColor: tone }]} />
        <Text style={styles.muted}>
          {mt5.trades ? `${mt5.trades} closed ${mt5.trades === 1 ? 'trade' : 'trades'}` : 'No closed MT5 trade in this period'}
          {mt5.openTrades ? ` · ${mt5.openTrades} running ${usd(mt5.openUsd)}` : ''}
        </Text>
        <View style={styles.tiles}>
          <View style={styles.tile}>
            <Text style={styles.muted}>Win rate</Text>
            <Text style={styles.value}>{rate(mt5.winRate)}</Text>
            <View style={styles.meter}><View style={[styles.meterFill, { width: `${mt5.winRate ?? 0}%` }]} /></View>
            <Text style={styles.small}>{mt5.wins} of {mt5.trades}</Text>
          </View>
          <View style={styles.tile}>
            <Text style={styles.muted}>Profit factor</Text>
            <Text style={styles.value}>{mt5.profitFactor ?? '—'}</Text>
            <Text style={styles.small}>Above 1 = profit</Text>
          </View>
          <View style={styles.tile}><Text style={styles.muted}>Average win</Text><Text style={styles.value}>{mt5.avgWin == null ? '—' : usd(mt5.avgWin)}</Text></View>
          <View style={styles.tile}><Text style={styles.muted}>Average loss</Text><Text style={styles.value}>{mt5.avgLoss == null ? '—' : usd(mt5.avgLoss)}</Text></View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Alerts P&L (estimate)</Text>
        <View style={styles.between}>
          <Text style={styles.mid}>{alerts.trades ? usd(alerts.netUsd) : '—'}</Text>
          <Text style={styles.muted}>Win rate <Text style={styles.strong}>{rate(alerts.winRate)}</Text> · PF <Text style={styles.strong}>{alerts.profitFactor ?? '—'}</Text></Text>
        </View>
        {counted ? (
          <>
            <View style={styles.split}>
              {OUTCOMES.map(({ key, color }) => (alerts.counts[key] > 0
                ? <View key={key} style={[styles.part, { flexGrow: alerts.counts[key], backgroundColor: color }]} /> : null))}
            </View>
            <View style={styles.legend}>
              {OUTCOMES.map(({ key, color }) => (
                <View key={key} style={styles.legendItem}>
                  <View style={[styles.swatch, { backgroundColor: color }]} />
                  <Text style={styles.muted}>{key} <Text style={styles.strong}>{alerts.counts[key]}</Text></Text>
                </View>
              ))}
              {alerts.counts.LIVE ? <Text style={styles.muted}>Live <Text style={styles.strong}>{alerts.counts.LIVE}</Text></Text> : null}
            </View>
          </>
        ) : null}
        <Text style={styles.small}>
          0.01 lot. Counts the highest target reached before the SL, as if the trade was closed exactly there, so it looks better than real trades.
        </Text>
      </View>

      {mt5.daily.length > 1 || alerts.daily.length > 1 ? (
        <View style={styles.page}>
          <View style={styles.row}>
            <Chips value={source} onPick={setChosen} options={[['mt5', 'Real MT5'], ['alerts', 'Alerts']]} />
          </View>
          {daily.length > 1 ? <DayBars key={source} daily={daily} money={usd} /> : <Text style={styles.muted}>One day only: no chart yet.</Text>}
        </View>
      ) : null}

      {alerts.trades > calm.alerts.trades ? (
        <View style={[styles.card, styles.dashed]}>
          <Text style={styles.strong}>If trades from 12 to 5 PM IST were left out</Text>
          <Text style={styles.muted}>MT5: {usd(mt5.netUsd)} → <Text style={styles.strong}>{usd(calm.mt5.netUsd)}</Text> · {rate(mt5.winRate)} → <Text style={styles.strong}>{rate(calm.mt5.winRate)}</Text></Text>
          <Text style={styles.muted}>Alerts: {usd(alerts.netUsd)} → <Text style={styles.strong}>{usd(calm.alerts.netUsd)}</Text> · {rate(alerts.winRate)} → <Text style={styles.strong}>{rate(calm.alerts.winRate)}</Text></Text>
          <Text style={styles.small}>For information only. No trade is stopped.</Text>
        </View>
      ) : null}
      {mt5.unsettled ? (
        <Text style={styles.small}>{mt5.unsettled} closed trades show the last profit seen before closing; the final amount comes from the MT5 history.</Text>
      ) : null}
    </View>
  );
}

function AlertCard({ alert, trades }: { alert: FusionAlert; trades: Trade[] }) {
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const symbol = alert.symbol ?? '—';
  const traded = alert.decision === 'BUY' || alert.decision === 'SELL';
  const status = alert.result?.status ?? 'LIVE';
  const best = status.startsWith('TP') ? Number(status[2]) : 0;
  const real = trades.length ? trades.reduce((sum, trade) => sum + trade.usd, 0) : undefined;
  const running = trades.some((trade) => trade.open);
  const main = real ?? alert.result?.usd;
  const entry = alert.signalEntry ?? alert.entry;
  const levels = [
    { label: 'SL', value: alert.signalSl ?? alert.sl, color: status === 'SL' ? DOWN : undefined, mark: '✕' },
    { label: 'Entry', value: entry, color: undefined, mark: '' },
    ...[alert.signalTp1 ?? alert.tp1, alert.signalTp2 ?? alert.tp2, alert.signalTp3 ?? alert.tp3]
      .map((value, i) => ({ label: `TP${i + 1}`, value, color: best > i ? UP : undefined, mark: '✓' })),
  ];
  const badge = status === 'SL' ? 'SL hit' : best ? `${status} ✓${alert.result?.open ? ' · running' : ''}` : status === 'NO_DATA' ? 'No price data' : 'Live';
  const badgeTone = status === 'SL' ? DOWN : best ? UP : '#8a968f';
  const tone = toneOf(main, '#8a968f');
  return (
    <View style={[styles.card, main ? { borderColor: `${tone}55` } : null]}>
      <View style={styles.between}>
        <View style={styles.titleBox}>
          <View style={styles.row}>
            <Text style={styles.symbol}>{symbol}</Text>
            {traded ? <Text style={[styles.pill, { borderColor: alert.decision === 'BUY' ? UP : DOWN }]}>{alert.decision}</Text> : <Text style={styles.pill}>{alert.decision}</Text>}
            <Text style={styles.pill}>{alert.timeframe ?? '—'}</Text>
          </View>
          <Text style={styles.small} numberOfLines={1}>{[timeText(alert.createdAt), traded ? strategyName(alert) : ''].filter(Boolean).join(' · ')}</Text>
        </View>
        {traded ? (
          <View style={styles.pnlBox}>
            <Text style={[styles.pnl, { color: tone }]}>{main == null ? '—' : usd(main)}</Text>
            <Text style={styles.small}>{real != null ? `MT5${running ? ' · running' : ''}` : main != null ? 'Estimate · 0.01 lot' : ''}</Text>
            {real != null && alert.result?.usd != null ? <Text style={styles.small}>Alert {usd(alert.result.usd)}</Text> : null}
          </View>
        ) : null}
      </View>

      {traded && entry != null ? (
        <View>
          <View style={styles.rail}>
            {status === 'SL' ? <View style={[styles.railFill, { left: 0, width: '25%', backgroundColor: DOWN }]} /> : null}
            {best ? <View style={[styles.railFill, { left: '25%', width: `${best * 25}%`, backgroundColor: UP }]} /> : null}
          </View>
          <View style={styles.levels}>
            {levels.map((level) => (
              <View key={level.label} style={styles.level}>
                <View style={[styles.dot, level.label === 'Entry' && styles.dotEntry, level.color ? { borderColor: level.color, backgroundColor: level.color } : null]} />
                <Text style={[styles.levelName, level.color ? styles.strong : null]}>{level.label}{level.color ? ` ${level.mark}` : ''}</Text>
                <Text style={styles.levelPrice} numberOfLines={1} adjustsFontSizeToFit>{price(symbol, level.value)}</Text>
                <Text style={styles.tiny}>
                  {level.label === 'Entry' || level.value == null ? ' ' : `${priceDifferenceToPips(symbol, Math.abs(level.value - entry)).toFixed(0)} pips`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.between}>
        {traded ? <Text style={[styles.badge, { backgroundColor: `${badgeTone}30` }]}>{badge}</Text> : <View />}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={10} onPress={() => setOpen((now) => !now)}>
          <Text style={styles.muted}>{open ? 'Hide details ▴' : 'Details ▾'}</Text>
        </Pressable>
      </View>
      {open ? (
        <View style={styles.details}>
          {alert.finalScore != null ? <Text style={styles.muted}>Fusion score {alert.finalScore.toFixed(1)}</Text> : null}
          {trades.map((trade) => (
            <Text key={trade.ticket} style={styles.muted}>
              MT5 #{trade.ticket}{trade.accountLogin ? ` · ${trade.accountLogin}` : ''} · {trade.volume} lot · {usd(trade.usd)}{trade.open ? ' · running' : ''}
            </Text>
          ))}
          {alert.mt5AutoTradeError ? <Text style={styles.muted}>MT5 ✕ {alert.mt5AutoTradeError}</Text> : null}
          {alert.pulseSummary ? <Text style={styles.muted}>{alert.pulseSummary}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function Chips<T extends string | number>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (value: T) => void }) {
  const styles = useThemedStyles(createStyles);
  return options.map(([key, label]) => (
    <Pressable
      key={key} accessibilityRole="button" accessibilityState={{ selected: key === value }}
      style={[styles.chip, key === value && styles.chipOn]} onPress={() => onPick(key)}
    >
      <Text style={[styles.chipText, key === value && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  ));
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    page: { gap: 12 },
    stale: { opacity: 0.55 },
    filters: { alignItems: 'center', gap: 6 },
    divider: { width: 1, height: 20, marginHorizontal: 4, backgroundColor: colors.line },
    chip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: colors.line },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    chipTextOn: { color: colors.accent },
    error: { color: colors.danger, fontSize: 13 },
    hero: { padding: 18, borderRadius: 20, borderWidth: 1 },
    card: { gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    dashed: { gap: 5, borderStyle: 'dashed', backgroundColor: 'transparent' },
    label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
    big: { marginTop: 4, color: colors.text, fontSize: 48, fontWeight: '800', letterSpacing: -1.5 },
    stroke: { width: 40, height: 4, marginVertical: 8, borderRadius: 2 },
    mid: { color: colors.text, fontSize: 26, fontWeight: '700' },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
    tile: { width: '50%', paddingRight: 14 },
    value: { marginTop: 2, color: colors.text, fontSize: 20, fontWeight: '700' },
    meter: { height: 6, marginVertical: 5, overflow: 'hidden', borderRadius: 3, backgroundColor: `${RATE}38` },
    meterFill: { height: '100%', borderRadius: 3, backgroundColor: RATE },
    muted: { color: colors.muted, fontSize: 12.5, lineHeight: 18 },
    small: { color: colors.muted, fontSize: 11.5, lineHeight: 16 },
    tiny: { color: colors.muted, fontSize: 10 },
    strong: { color: colors.text, fontWeight: '700' },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    split: { flexDirection: 'row', gap: 2, height: 8 },
    part: { flexBasis: 0, borderRadius: 3 },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    swatch: { width: 9, height: 9, borderRadius: 3 },
    titleBox: { flex: 1, minWidth: 0, gap: 4 },
    symbol: { color: colors.text, fontSize: 16, fontWeight: '700' },
    pill: { paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden', borderRadius: 99, borderWidth: 1, borderColor: colors.line, color: colors.text, fontSize: 10.5, fontWeight: '700' },
    pnlBox: { alignItems: 'flex-end' },
    pnl: { fontSize: 23, fontWeight: '800', letterSpacing: -0.5 },
    rail: { position: 'absolute', top: 5, left: '10%', right: '10%', height: 4, borderRadius: 2, backgroundColor: colors.line },
    railFill: { position: 'absolute', top: 0, height: 4, borderRadius: 2 },
    levels: { flexDirection: 'row' },
    level: { flex: 1, alignItems: 'center' },
    dot: { width: 14, height: 14, marginBottom: 6, borderRadius: 7, borderWidth: 3, borderColor: colors.line, backgroundColor: colors.panel },
    dotEntry: { borderColor: colors.text },
    levelName: { color: colors.muted, fontSize: 11, fontWeight: '600' },
    levelPrice: { marginTop: 2, color: colors.text, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    badge: { paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden', borderRadius: 99, color: colors.text, fontSize: 11.5, fontWeight: '700' },
    details: { gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  });
}
