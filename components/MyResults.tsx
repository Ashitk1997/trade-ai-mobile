import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { indiaFetch, type IndiaPositionHistory } from '@/lib/india-auto-trade';
import { useMarketMode } from '@/lib/market-choice';
import { adviceFor, ENOUGH, hourText, livePaper, percent, type AdviceStrategy, type ExitResult, type HourResult } from '@/lib/result-advice';

type Source = 'LIVE' | 'PAPER' | 'FOREX';
type StrategyRow = AdviceStrategy;
type Results = {
  trades: number; wins: number; winRate: number; net: number; profitFactor: number | null; maxDrawdown: number; byStrategy: StrategyRow[]; daily: ResultDay[];
  byHour?: HourResult[]; exits?: ExitResult[]; high?: { trades: number; missed: number };
};
type BacktestRow = { strategyId: string; trades: number; winRate: number };
type Backtest = { india?: { rows: BacktestRow[] } | null; forex?: { rows: BacktestRow[] } | null; forexEngine?: { rows: BacktestRow[] } | null };

export type ResultDay = { day: string; trades: number; net: number; cumulative: number };

const PERIODS = [{ days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 90, label: '3 months' }, { days: 365, label: '1 year' }];
const SOURCE: Record<Source, string> = { LIVE: 'India live', PAPER: 'India paper', FOREX: 'Forex' };
const TOP = 6;

const day = (back = 0) => new Date(Date.now() + 5.5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);
const plain = (value: number, digits = 0) => Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: digits });
const sign = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '');
const rupees = (value: number) => `${sign(value)}₹${plain(value)}`;
const pips = (value: number) => `${sign(value)}${plain(value, 1)} pips`;
const factor = (row: { profitFactor?: number | null; wins: number }) =>
  (row.profitFactor === undefined || (row.profitFactor === null && !row.wins) ? '—' : row.profitFactor === null ? '∞' : row.profitFactor.toFixed(2));

const fromIndia = (history: IndiaPositionHistory): Results => ({
  trades: history.summary.trades,
  wins: history.summary.wins,
  winRate: history.summary.winRate,
  net: history.summary.netPnl,
  profitFactor: history.insights?.profitFactor ?? null,
  maxDrawdown: history.insights?.maxDrawdown ?? 0,
  byStrategy: (history.insights?.byStrategy ?? []).map((row) => ({ ...row, net: row.netPnl })),
  daily: (history.insights?.daily ?? []).map((row) => ({ day: row.day, trades: row.trades, net: row.netPnl, cumulative: row.cumulative })),
  byHour: (history.insights?.byHour ?? []).map((row) => ({ ...row, net: row.netPnl })),
  exits: (history.insights?.exits ?? []).map((row) => ({ ...row, net: row.netPnl ?? 0 })),
  high: history.insights?.high,
});

/** Profit and loss as chart fills; they stay apart for colour-blind readers too. Blue is the win rate. */
const UP = '#22b08a';
const DOWN = '#d6513f';
const RATE = '#5b9be0';
const CIRCLE = 104;
/** More days than this are joined, so every bar stays wide enough to touch. */
const MAX_BARS = 32;
const CHART = 132;
const dayText = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/** What each day made, up or down from one line. Touch or slide to read a bar. */
export function DayBars({ daily, money }: { daily: ResultDay[]; money: (value: number) => string }) {
  const styles = useThemedStyles(createStyles);
  const [active, setActive] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const size = Math.ceil(daily.length / MAX_BARS);
  const bars = Array.from({ length: Math.ceil(daily.length / size) }, (_, i) => {
    const part = daily.slice(i * size, (i + 1) * size);
    return {
      from: part[0].day, to: part[part.length - 1].day, net: part.reduce((sum, d) => sum + d.net, 0),
      trades: part.reduce((sum, d) => sum + d.trades, 0), total: part[part.length - 1].cumulative,
    };
  });
  const top = Math.max(0, ...bars.map((bar) => bar.net));
  const bottom = Math.max(0, ...bars.map((bar) => -bar.net));
  const scale = CHART / (top + bottom || 1);
  const index = active === null ? bars.length - 1 : Math.min(active, bars.length - 1);
  const shown = bars[index];
  const pick = (x: number) => { if (width) setActive(Math.max(0, Math.min(bars.length - 1, Math.floor((x / width) * bars.length)))); };
  return (
    <View style={styles.chart}>
      <View style={styles.rowTop}>
        <Text style={styles.muted}>{dayText(shown.from)}{shown.to !== shown.from ? ` – ${dayText(shown.to)}` : ''} · {shown.trades} {shown.trades === 1 ? 'trade' : 'trades'}</Text>
        <Text style={styles.net}>{money(shown.net)}</Text>
      </View>
      <View
        style={styles.plot} accessible accessibilityLabel={`Result of each day. ${dayText(shown.from)}: ${money(shown.net)}`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => pick(event.nativeEvent.locationX)} onResponderMove={(event) => pick(event.nativeEvent.locationX)}
      >
        <View style={[styles.zero, { top: top * scale }]} pointerEvents="none" />
        {bars.map((bar, i) => {
          const height = Math.max(bar.net ? 2 : 0, Math.abs(bar.net) * scale);
          return (
            <View key={bar.from} style={styles.slot} pointerEvents="none">
              <View
                style={[
                  bar.net >= 0 ? styles.barUp : styles.barDown,
                  { height, top: bar.net >= 0 ? top * scale - height : top * scale, opacity: active === null || i === index ? 1 : 0.4 },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.rowTop}>
        <Text style={styles.note}>{dayText(daily[0].day)}</Text>
        <Text style={styles.note}>Total by then {money(shown.total)}</Text>
        <Text style={styles.note}>{dayText(daily[daily.length - 1].day)}</Text>
      </View>
    </View>
  );
}

/** Rows with a profit or loss bar from one zero line. */
function NetBars({ title, rows, money }: { title: string; rows: Array<{ id: string; name: string; net: number; detail: string }>; money: (value: number) => string }) {
  const styles = useThemedStyles(createStyles);
  const most = Math.max(1, ...rows.map((row) => Math.abs(row.net)));
  const both = rows.some((row) => row.net > 0) && rows.some((row) => row.net < 0);
  const room = both ? 50 : 100;
  return (
    <View style={styles.chart}>
      <Text style={styles.name}>{title}</Text>
      {rows.map((row) => {
        const size = Math.max(1, (Math.abs(row.net) / most) * room);
        return (
          <View key={row.id} style={styles.netRow}>
            <View style={styles.rowTop}>
              <Text style={styles.label} numberOfLines={1}>{row.name}</Text>
              <Text style={styles.muted}>{row.detail} · <Text style={styles.net}>{money(row.net)}</Text></Text>
            </View>
            <View style={styles.bar}>
              <View style={[styles.netFill, { width: `${size}%`, left: `${both ? (row.net >= 0 ? 50 : 50 - size) : 0}%`, backgroundColor: row.net >= 0 ? UP : DOWN }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** One win rate as a circle. Each half shows a turned half ring: the app has no SVG library. */
function RateCircle({ side, label, result }: { side?: { trades: number; wins: number; winRate: number }; label: 'Live' | 'Paper'; result: string }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const known = Boolean(side?.trades);
  const rate = known ? Math.min(100, Math.max(0, side!.winRate)) : 0;
  const ink = label === 'Live' ? RATE : colors.muted;
  const arc = { borderTopColor: ink, borderRightColor: ink };
  return (
    <View style={styles.circleBox} accessible accessibilityLabel={known ? `${label} win rate ${side!.winRate}%, ${side!.wins} of ${side!.trades} trades, ${result}` : `${label}: no closed trades`}>
      <View style={styles.circle}>
        <View style={[styles.ring, { borderColor: colors.line }]} />
        {rate > 0 ? (
          <View style={[styles.half, { right: 0 }]}>
            <View style={[styles.ring, { right: 0 }, arc, { transform: [{ rotate: `${Math.min(rate, 50) * 3.6 - 135}deg` }] }]} />
          </View>
        ) : null}
        {rate > 50 ? (
          <View style={[styles.half, { left: 0 }]}>
            <View style={[styles.ring, { left: 0 }, arc, { transform: [{ rotate: `${(rate - 50) * 3.6 + 45}deg` }] }]} />
          </View>
        ) : null}
        <Text style={styles.circleValue}>{known ? `${side!.winRate}%` : '—'}</Text>
      </View>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.net}>{known ? result : 'No closed trades'}</Text>
      {known ? <Text style={styles.muted}>{side!.wins} of {side!.trades} won</Text> : null}
    </View>
  );
}

/** Dashboard: the user's own closed trades, win rate per strategy. Same numbers as the web dashboard. */
export function MyResults() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const mode = useMarketMode();
  const [days, setDays] = useState(30);
  const [picked, setPicked] = useState<Source | null>(null);
  const [results, setResults] = useState<Partial<Record<Source, Results>>>({});
  const [errors, setErrors] = useState<Partial<Record<Source, string>>>({});
  const [loading, setLoading] = useState(true);
  const [all, setAll] = useState(false);
  const [backtest, setBacktest] = useState<Backtest | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch<Backtest>('/strategy-performance', { token, skipLoader: true }).then(setBacktest).catch(() => undefined);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      if (!token) return undefined;
      let active = true;
      setLoading(true);
      const jobs: Array<[Source, Promise<Results>]> = [];
      if (mode !== 'forex') {
        for (const kind of ['LIVE', 'PAPER'] as const) {
          jobs.push([kind, indiaFetch<IndiaPositionHistory>(`positions/history?from=${day(days - 1)}&to=${day()}&mode=${kind}`, token).then(fromIndia)]);
        }
      }
      if (mode !== 'india') jobs.push(['FOREX', apiFetch<Results>(`/auto-trade/strategy-results?days=${days}`, { token, skipLoader: true })]);
      void Promise.allSettled(jobs.map(([, job]) => job)).then((done) => {
        if (!active) return;
        const next: Partial<Record<Source, Results>> = {};
        const failed: Partial<Record<Source, string>> = {};
        done.forEach((one, i) => {
          if (one.status === 'fulfilled') next[jobs[i][0]] = one.value;
          else failed[jobs[i][0]] = one.reason instanceof Error ? one.reason.message : 'Could not load the results.';
        });
        setResults(next);
        setErrors(failed);
        setLoading(false);
      });
      return () => { active = false; };
    }, [days, mode, token]),
  );

  const sources: Source[] = mode === 'forex' ? ['FOREX'] : mode === 'india' ? ['LIVE', 'PAPER'] : ['LIVE', 'PAPER', 'FOREX'];
  const source = picked && sources.includes(picked) ? picked : sources.find((id) => results[id]?.trades) ?? (mode === 'forex' ? 'FOREX' : 'PAPER');
  const data = results[source];
  const money = source === 'FOREX' ? pips : rupees;
  const tone = (value: number) => ({ color: value > 0 ? colors.accent : value < 0 ? colors.danger : colors.text });
  const rows = data ? [...data.byStrategy].sort((a, b) => Number(b.trades >= ENOUGH) - Number(a.trades >= ENOUGH) || b.winRate - a.winRate || b.net - a.net) : [];

  /** Backtest win rate over all indices or symbols of the strategy. */
  const backtestOf = (id: string) => {
    const past = (source === 'FOREX' ? [...(backtest?.forexEngine?.rows ?? []), ...(backtest?.forex?.rows ?? [])] : backtest?.india?.rows ?? []).filter((row) => row.strategyId === id);
    const trades = past.reduce((sum, row) => sum + row.trades, 0);
    return trades ? past.reduce((sum, row) => sum + row.trades * row.winRate, 0) / trades : undefined;
  };
  const advice = data?.trades ? adviceFor({ source, rows, hours: data.byHour ?? [], backtest: backtestOf, money }) : [];
  const pairs = source === 'FOREX' ? [] : livePaper(results.LIVE?.byStrategy ?? [], results.PAPER?.byStrategy ?? []);
  const count = (trades: number) => `${trades} ${trades === 1 ? 'trade' : 'trades'}`;

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.kicker}>YOUR TRADES</Text>
        <Text style={styles.title}>Win rate by strategy</Text>
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {PERIODS.map((period) => (
          <Pressable
            key={period.days} accessibilityRole="tab" accessibilityState={{ selected: days === period.days }}
            style={[styles.tab, days === period.days && styles.tabOn]} onPress={() => setDays(period.days)}
          >
            <Text style={[styles.tabText, days === period.days && styles.tabTextOn]}>{period.label}</Text>
          </Pressable>
        ))}
      </View>
      {sources.length > 1 ? (
        <View style={styles.tabs} accessibilityRole="tablist">
          {sources.map((id) => (
            <Pressable
              key={id} accessibilityRole="tab" accessibilityState={{ selected: source === id }}
              style={[styles.tab, source === id && styles.tabOn]} onPress={() => { setPicked(id); setAll(false); }}
            >
              <Text style={[styles.tabText, source === id && styles.tabTextOn]} numberOfLines={1}>{SOURCE[id]}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {loading && !data ? <ActivityIndicator color={colors.accent} /> : null}
      {errors[source] ? <Text style={styles.loss}>{errors[source]}</Text> : null}
      {data && !data.trades ? <Text style={styles.muted}>No closed {SOURCE[source].toLowerCase()} trades in this period.</Text> : null}
      {data?.trades ? (
        <>
          <View style={styles.tiles}>
            {[
              { label: 'WIN RATE', value: `${data.winRate}%`, sub: `${data.wins} of ${data.trades} trades`, style: { color: colors.text } },
              { label: 'NET', value: money(data.net), sub: `Profit factor ${factor(data)}`, style: tone(data.net) },
              { label: 'LARGEST FALL', value: money(-data.maxDrawdown), sub: 'from the highest point', style: tone(-data.maxDrawdown) },
            ].map((tile) => (
              <View key={tile.label} style={styles.tile}>
                <Text style={styles.tileLabel}>{tile.label}</Text>
                <Text style={[styles.tileValue, tile.style]} numberOfLines={1} adjustsFontSizeToFit>{tile.value}</Text>
                <Text style={styles.tileSub} numberOfLines={2}>{tile.sub}</Text>
              </View>
            ))}
          </View>
          {advice.length ? (
            <View style={styles.advice}>
              <Text style={styles.name}>What stands out</Text>
              {advice.map((one) => (
                <View key={one.title} style={[styles.adviceRow, { borderLeftColor: one.tone === 'bad' ? DOWN : one.tone === 'good' ? UP : colors.quiet }]}>
                  <Text style={styles.label}>{one.title}</Text>
                  <Text style={styles.adviceText}>{one.text}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {data.daily.length > 1 ? <DayBars key={`${source}-${days}`} daily={data.daily} money={money} /> : null}
          {(source === 'FOREX' ? [] : all ? rows : rows.slice(0, TOP)).map((row) => (
            <View key={row.id} style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.name} numberOfLines={1}>{row.name}</Text>
                <Text style={[styles.net, tone(row.net)]}>{money(row.net)}</Text>
              </View>
              <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, row.winRate)}%` }]} /></View>
              <View style={styles.rowTop}>
                <View style={styles.inline}>
                  <Text style={styles.stat}>Win {row.winRate}%</Text>
                  <Text style={styles.stat}>PF {factor(row)}</Text>
                </View>
                <Text style={styles.muted}>{row.wins}W / {row.trades - row.wins}L</Text>
              </View>
              {row.trades < ENOUGH ? <Text style={styles.note}>Too early to judge: {row.trades} of {ENOUGH} trades.</Text> : null}
            </View>
          ))}
          {source !== 'FOREX' && rows.length > TOP ? (
            <Pressable accessibilityRole="button" style={styles.btn} onPress={() => setAll(!all)}>
              <Text style={styles.btnText}>{all ? 'Show less' : `Show all ${rows.length}`}</Text>
            </Pressable>
          ) : null}
          {data.byHour?.length ? (
            <NetBars
              title={source === 'FOREX' ? 'By the hour it closed (IST)' : 'By the hour you entered (IST)'} money={money}
              rows={data.byHour.map((row) => ({ id: String(row.hour), name: hourText(row.hour), net: row.net, detail: `${row.wins} of ${row.trades} won` }))}
            />
          ) : null}
          {data.exits?.length ? (
            <NetBars title="How trades closed" money={money} rows={data.exits.map((row) => ({ id: row.reason, name: row.label, net: row.net, detail: count(row.count) }))} />
          ) : null}
          {data.high?.trades && data.high.missed > 0 ? (
            <Text style={styles.note}>
              At their best price, {count(data.high.trades)} were worth {money(data.high.missed).replace('+', '')} more in all. Nobody sells every trade at the top; a very large number means exits may be late.
            </Text>
          ) : null}
          {source !== 'FOREX' ? (
            <View style={styles.chart}>
              <Text style={styles.name}>Live against paper · win rate</Text>
              <Text style={styles.label}>All trades</Text>
              <View style={styles.circles}>
                <RateCircle label="Live" side={results.LIVE} result={money(results.LIVE?.net ?? 0)} />
                <RateCircle label="Paper" side={results.PAPER} result={money(results.PAPER?.net ?? 0)} />
              </View>
              {pairs.map((pair) => (
                <View key={pair.id} style={styles.pair}>
                  <View style={styles.rowTop}>
                    <Text style={styles.label} numberOfLines={1}>{pair.name}</Text>
                    <Text style={[styles.stat, { color: pair.tone === 'bad' ? colors.danger : pair.tone === 'good' ? colors.accent : colors.muted }]}>{pair.text}</Text>
                  </View>
                  <View style={styles.circles}>
                    <RateCircle label="Live" side={pair.live} result={percent(pair.live.returnPct)} />
                    <RateCircle label="Paper" side={pair.paper} result={percent(pair.paper.returnPct)} />
                  </View>
                </View>
              ))}
              <Text style={styles.note}>
                {pairs.length
                  ? 'The % under a strategy is net per ₹100 of option premium, so different lots compare fairly. All trades can hold different strategies live and on paper.'
                  : 'No strategy has closed trades in both yet, so these are different strategies. Each strategy gets its own two circles once it has traded live and on paper.'}
              </Text>
            </View>
          ) : null}
          <Text style={styles.note}>
            A high win rate alone is not profit: check the net too.{source === 'FOREX' ? ' Auto trades, in pips.' : ' Net is after estimated charges.'}
            {source === 'PAPER' ? ' Paper: no real money.' : ''}
          </Text>
        </>
      ) : null}

    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    head: { gap: 2 },
    kicker: { color: colors.accent, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
    title: { color: colors.text, fontSize: 17, fontWeight: '800' },
    tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
    tab: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
    tabOn: { backgroundColor: colors.accentDim },
    tabText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    tabTextOn: { color: colors.accent },
    tiles: { flexDirection: 'row', gap: 8 },
    tile: { flex: 1, minWidth: 0, gap: 3, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
    tileLabel: { color: colors.quiet, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
    tileValue: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
    tileSub: { color: colors.muted, fontSize: 10 },
    row: { gap: 6, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    name: { color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
    net: { color: colors.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
    chart: { gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
    advice: { gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
    adviceRow: { gap: 2, paddingLeft: 10, borderLeftWidth: 3 },
    adviceText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    label: { color: colors.text, fontSize: 13, fontWeight: '600', flexShrink: 1 },
    netRow: { gap: 5 },
    circles: { flexDirection: 'row', gap: 12 },
    pair: { gap: 10, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
    circleBox: { flex: 1, alignItems: 'center', gap: 2 },
    circle: { width: CIRCLE, height: CIRCLE, marginBottom: 6, alignItems: 'center', justifyContent: 'center' },
    ring: { position: 'absolute', top: 0, width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, borderWidth: 9, borderColor: 'transparent' },
    half: { position: 'absolute', top: 0, width: CIRCLE / 2, height: CIRCLE, overflow: 'hidden' },
    circleValue: { color: colors.text, fontSize: 20, fontWeight: '700' },
    netFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
    plot: { height: CHART, flexDirection: 'row' },
    slot: { flex: 1, height: CHART, paddingHorizontal: 1 },
    zero: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.line },
    barUp: { position: 'relative', alignSelf: 'center', width: '100%', maxWidth: 22, backgroundColor: UP, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
    barDown: { position: 'relative', alignSelf: 'center', width: '100%', maxWidth: 22, backgroundColor: DOWN, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
    bar: { height: 9, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 4, backgroundColor: RATE },
    stat: { color: colors.text, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted, fontSize: 12 },
    note: { color: colors.quiet, fontSize: 10, lineHeight: 15 },
    loss: { color: colors.danger, fontSize: 12 },
    btn: { alignSelf: 'flex-end', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
    btnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  });
}
