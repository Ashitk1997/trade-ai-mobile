import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { alpha } from '@/components/IndiaUi';
import { SortChips, sortRows, type Sort } from '@/components/SortChips';
import { BacktestVersus, StrategyHeatmap, StrategyMap, StrategyRace, type PeriodCell } from '@/components/StrategyCharts';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { forexStrategyRows, type ForexStrategyRow } from '@/lib/forex-strategy-rows';
import type { AdviceStrategy } from '@/lib/result-advice';
import { usePlanAccess } from '@/lib/plan-access';

type IndiaRow = {
  strategyId: string; name: string; side: string; underlying: string; timeframe: number; trades: number; winRate: number;
  profitFactor: number | null; netPoints: number; maxDrawdownPoints: number; estimateInr?: number; cells?: PeriodCell[];
};
type ForexRow = {
  strategyId: string; name: string; side: string; symbol: string; timeframe: string; trades: number; winRate: number;
  profitFactor: number | null; netPips: number; maxDrawdownPips: number; cells?: PeriodCell[];
  /** The same trades followed on smaller candles, after the spread. Missing in older results. */
  realistic?: { trades: number; winRate: number; profitFactor: number | null; netPips: number; maxDrawdownPips: number; cells?: PeriodCell[] };
};
/** Only when dates were asked. `stored`: all the days there are. `ready` false: the dates work after the next daily backtest. */
type AskedDates = { stored?: { from: string; to: string }; ready?: boolean; cell?: 'DAY' | 'WEEK' };
type Performance = {
  india?: { from: string; to: string; rows: IndiaRow[] } & AskedDates | null;
  forex: { from: string; to: string; rows: ForexRow[] } & AskedDates | null;
  /** Backtest strategies (not candlestick) on gold over three months. */
  forexEngine?: { from: string; to: string; rows: ForexRow[] } & AskedDates | null;
  note: string;
};
type Market = 'india' | 'forex' | 'gold';
const TAB: Record<Market, string> = { india: 'India options', forex: 'Forex candles', gold: 'Gold strategies' };
type Preset = 'D7' | 'D30' | 'D91' | 'D365' | 'CUSTOM';
/** The same for every market. Gold has only three months of backtest; the line under the dates says so. */
const PRESETS: Array<{ id: Preset; label: string; days: number }> = [
  { id: 'D7', label: '7 days', days: 7 }, { id: 'D30', label: 'Last month', days: 30 }, { id: 'D91', label: '3 months', days: 91 },
  { id: 'D365', label: '1 year', days: 365 }, { id: 'CUSTOM', label: 'Choose dates', days: 0 },
];
/** IST day, `back` days ago. */
const istDay = (back = 0) => new Date(Date.now() + 5.5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);
const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00Z`));
/** `mine`: the user's own closed trades of the same dates (gold). */
type Row = { id: string; mine?: ForexStrategyRow; key: string; name: string; side: string; market: string; tf: string; trades: number; winRate: number; pf: number | null; net: number; netText: string; extra?: string; drawdown?: string; cells?: PeriodCell[]; /** Dollars of the realistic result for 0.01 lot. */ real?: number };

type SortKey = 'winRate' | 'net' | 'pf' | 'trades' | 'name' | 'ownNet' | 'ownWinRate' | 'ownTrades';
const OWN_SORTS: Array<{ key: SortKey; label: string }> = [{ key: 'ownNet', label: 'Your net' }, { key: 'ownWinRate', label: 'Your win rate' }, { key: 'ownTrades', label: 'Your trades' }];
const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'winRate', label: 'Win rate' }, { key: 'net', label: 'Net P&L' }, { key: 'pf', label: 'Profit factor' }, { key: 'trades', label: 'Trades' }, { key: 'name', label: 'Name' },
];

const TOP = 5;
/** Lines of the heatmap before "Show all". */
const LINES = 10;
const INDEX_COLORS: Record<string, string> = { NIFTY: '#7fb4ff', BANKNIFTY: '#c49bff', SENSEX: '#ffb36b' };
const num = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 1 });
const signed = (value: number) => `${value >= 0 ? '+' : '−'}${num(Math.abs(value))}`;
const byResult = (a: Row, b: Row) =>
  (b.trades ? (b.pf ?? 99) : -1) - (a.trades ? (a.pf ?? 99) : -1) || b.winRate - a.winRate;
/**
 * Dollars for 0.01 lot: one pip is $0.10 on gold (1 oz, pip 0.1) and on pairs priced in dollars (1,000 units, pip
 * 0.0001). Other pairs need an exchange rate, so they have no value here.
 */
const usdAtMicroLot = (symbol: string, pips: number) => (symbol.toUpperCase().endsWith('USD') ? pips * 0.1 : undefined);
const usdText = (value: number | undefined) =>
  (value === undefined ? '—' : `${value < 0 ? '−' : '+'}$${Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`);

/** Highest win rate first, then profit factor. Strategies without trades come last. */
const byWinRate = (a: Row, b: Row) => Number(b.trades > 0) - Number(a.trades > 0) || b.winRate - a.winRate || byResult(a, b);

/** Dashboard: backtest results of every strategy. over the chosen dates. India: best profit factor first; forex and gold: highest win rate first. */
/** `indiaOnly`: India results only, without the market tabs (an India-only plan). */
export function StrategyPerformance({ indiaOnly = false }: { indiaOnly?: boolean } = {}) {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const access = usePlanAccess();
  const [data, setData] = useState<Performance | null>(null);
  const [error, setError] = useState('');
  const [market, setMarket] = useState<Market>('india');
  const [all, setAll] = useState(false);
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [kind, setKind] = useState<'original' | 'realistic'>('original');
  const [chosen, setChosen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Sort<SortKey> | null>(null);
  const sort: Sort<SortKey> = picked ?? { key: market === 'india' ? 'pf' : 'winRate', down: true };

  const [preset, setPreset] = useState<Preset>('D30');
  /** What is typed; it is used once both are real days. */
  const [typed, setTyped] = useState(() => ({ from: istDay(29), to: istDay() }));
  const [custom, setCustom] = useState(typed);
  const [loading, setLoading] = useState(true);
  const [own, setOwn] = useState<AdviceStrategy[] | null>(null);
  const [ownError, setOwnError] = useState('');
  const [running, setRunning] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const opened = useRef(false);
  const from = preset === 'CUSTOM' ? custom.from : istDay(PRESETS.find((one) => one.id === preset)!.days - 1);
  const to = preset === 'CUSTOM' ? custom.to : istDay();
  const type = (next: { from: string; to: string }) => {
    setTyped(next);
    if (isDay(next.from) && isDay(next.to) && next.from <= next.to) setCustom(next);
  };

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const range = `from=${from}&to=${to}`;
    setLoading(true);
    setError('');
    setOwnError('');
    const jobs: Array<Promise<void>> = [
      apiFetch<Performance>(`/strategy-performance?${range}`, { token, skipLoader: true }).then((body) => {
        if (!active) return;
        setData(body);
        if (!opened.current && !indiaOnly && !body.india?.rows.length && body.forex?.rows.length) setMarket('forex');
        opened.current = true;
      }).catch((e: unknown) => {
        if (!active) return;
        setData(null);
        setError(e instanceof Error ? e.message : 'Could not load strategy results.');
      }),
    ];
    if (!indiaOnly) {
      jobs.push(apiFetch<{ byStrategy: AdviceStrategy[] }>(`/auto-trade/strategy-results?${range}`, { token, skipLoader: true })
        .then((body) => { if (active) setOwn(body.byStrategy ?? []); })
        .catch((e: unknown) => {
          if (!active) return;
          setOwn(null);
          setOwnError(e instanceof Error ? e.message : 'Request failed.');
        }));
    }
    void Promise.all(jobs).then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, from, to, indiaOnly]);

  useEffect(() => {
    if (!token || indiaOnly) return undefined;
    let active = true;
    apiFetch<Array<{ strategyId?: string; enabled?: boolean }>>('/auto-trade', { token, skipLoader: true })
      .then((list) => { if (active) setRunning(list.filter((row) => row.enabled).map((row) => row.strategyId ?? '')); }).catch(() => undefined);
    apiFetch<Array<{ id: string; name: string }>>('/strategies/catalog', { token, skipLoader: true })
      .then((list) => { if (active) setNames(Object.fromEntries(list.map((row) => [row.id, row.name]))); }).catch(() => undefined);
    return () => { active = false; };
  }, [token, indiaOnly]);

  const rows = useMemo<Row[]>(() => {
    if (!data && market !== 'gold') return [];
    const mine = new Map((market === 'gold' ? forexStrategyRows(names, own ?? [], running) : []).map((row) => [row.id, row]));
    const list: Row[] = market === 'india'
      ? (data?.india?.rows ?? []).map((r) => ({
        id: r.strategyId, key: `${r.strategyId}-${r.underlying}`, name: r.name, side: r.side === 'BUY' ? 'CE' : r.side === 'SELL' ? 'PE' : 'CE/PE',
        market: r.underlying, tf: `${r.timeframe}m`, trades: r.trades, winRate: r.winRate, pf: r.profitFactor, net: r.netPoints,
        netText: `${signed(r.netPoints)} pts`, drawdown: `${num(r.maxDrawdownPoints)} pts`, cells: r.cells,
        extra: r.estimateInr === undefined ? undefined : `${r.estimateInr >= 0 ? '+' : '−'}₹${Math.abs(r.estimateInr).toLocaleString('en-IN')}`,
      }))
      : ((market === 'gold' ? data?.forexEngine?.rows : data?.forex?.rows) ?? []).map((row) => ({
        ...row, ...(kind === 'realistic' ? row.realistic : undefined), real: row.realistic && usdAtMicroLot(row.symbol, row.realistic.netPips),
      })).map((r) => ({
        real: r.real,
        id: r.strategyId, mine: mine.get(r.strategyId), key: `${r.strategyId}-${r.symbol}`, name: r.name, side: r.side === 'BOTH' ? 'BUY/SELL' : r.side, market: r.symbol, tf: r.timeframe, trades: r.trades,
        winRate: r.winRate, pf: r.profitFactor, net: r.netPips, netText: `${signed(r.netPips)} pips`, drawdown: `${num(r.maxDrawdownPips)} pips`, cells: r.cells,
        extra: r.symbol.toUpperCase().endsWith('USD') ? `${usdText(usdAtMicroLot(r.symbol, r.netPips))} · 0.01 lot` : undefined,
      }));
    // Own trades of a strategy that has no backtest row.
    const known = new Set(list.map((r) => r.id));
    for (const row of mine.values()) {
      if (!known.has(row.id)) list.push({ id: row.id, mine: row, key: row.id, name: row.name, side: '', market: '', tf: '', trades: 0, winRate: 0, pf: null, net: 0, netText: '—' });
    }
    list.sort(market === 'india' ? byResult : byWinRate);
    if (!picked) return list;
    return sortRows(list, (r) => {
      switch (picked.key) {
        case 'name': return r.name;
        case 'ownTrades': return r.mine?.trades;
        case 'ownNet': return r.mine?.trades ? r.mine.net : undefined;
        case 'ownWinRate': return r.mine?.trades ? r.mine.winRate : undefined;
        case 'pf': return r.trades ? r.pf ?? Infinity : undefined;
        default: return r.trades ? r[picked.key] : undefined;
      }
    }, picked.down);
  }, [data, market, picked, own, running, names, kind]);

  const set = market === 'gold' ? data?.forexEngine : data?.[market];
  const showOwn = market === 'gold';
  const hasRealistic = market !== 'india' && Boolean((market === 'gold' ? data?.forexEngine : data?.forex)?.rows.some((row) => row.realistic));
  const showReal = hasRealistic && kind === 'original';
  const stored = set && 'stored' in set ? set.stored : undefined;
  const waiting = Boolean(set && 'ready' in set && set.ready === false);
  const outside = Boolean(stored && !waiting && (to < stored.from || from > stored.to));
  const covers = stored ? `The backtest covers ${stored.from} – ${stored.to}.` : '';
  const when = !set ? ''
    : waiting ? `The dates start working after the next daily backtest. Until then the numbers are for ${set.from} – ${set.to}.`
      : outside ? `No backtest for these dates. ${covers}`
        : `${set.from} – ${set.to}${stored && from < stored.from ? `. ${covers}` : ''}`;
  const shown = all ? rows : rows.filter((row, i) => i < TOP || row.mine?.trades || row.mine?.running);
  const chart = view === 'chart';
  const traded = useMemo(() => rows.filter((row) => row.trades > 0).sort((a, b) => b.net - a.net), [rows]);
  const lines = useMemo(() => (all ? traded : traded.slice(0, LINES)), [all, traded]);
  const several = new Set(traded.map((row) => row.market)).size > 1;
  const detail = traded.find((row) => row.key === chosen);
  const pick = (key: string) => setChosen((now) => (now === key ? null : key));
  const more = chart ? traded.length > LINES : all || rows.length > shown.length;
  const feature = market === 'india' ? 'india_candlestick' : market === 'gold' ? 'auto_trade' : 'candlestick';
  const locked = !access.allows(feature);
  const open = () => (locked
    ? router.push({ pathname: '/(menu)/plan', params: { feature } })
    : router.push(market === 'india' ? '/(menu)/india-strategies' : '/(menu)/forex-strategies'));

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.kicker}>BACKTEST · {preset === 'CUSTOM' ? `${from} – ${to}` : PRESETS.find((one) => one.id === preset)!.label.toUpperCase()}</Text>
        <Text style={styles.title}>Strategy results</Text>
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(indiaOnly ? [] : ['india', 'forex', 'gold'] as Market[]).map((id) => (
          <Pressable
            key={id} accessibilityRole="tab" accessibilityState={{ selected: market === id }}
            style={[styles.tab, market === id && styles.tabOn]} onPress={() => { setMarket(id); setAll(false); setPicked(null); setChosen(null); }}
          >
            <Text style={[styles.tabText, market === id && styles.tabTextOn]}>{TAB[id]}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.inline}>
        {PRESETS.map((one) => (
          <Pressable
            key={one.id} accessibilityRole="button" accessibilityState={{ selected: preset === one.id }} style={[styles.date, preset === one.id && styles.dateOn]}
            onPress={() => { if (one.id === 'CUSTOM') { setTyped({ from, to }); setCustom({ from, to }); } setPreset(one.id); }}
          >
            <Text style={[styles.tabText, preset === one.id && styles.tabTextOn]}>{one.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {preset === 'CUSTOM' ? (
        <View style={styles.inline}>
          {(['from', 'to'] as const).map((end) => (
            <View key={end} style={styles.dateField}>
              <Text style={styles.muted}>{end === 'from' ? 'From' : 'To'} (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.dateInput} value={typed[end]} onChangeText={(text) => type({ ...typed, [end]: text.trim() })}
                accessibilityLabel={end === 'from' ? 'From date' : 'To date'} keyboardType="numbers-and-punctuation" autoCorrect={false} maxLength={10}
              />
            </View>
          ))}
        </View>
      ) : null}
      {preset === 'CUSTOM' && (typed.from !== custom.from || typed.to !== custom.to) ? <Text style={styles.loss}>Enter the dates as YYYY-MM-DD, the start first.</Text> : null}
      <View style={styles.tabs} accessibilityRole="tablist">
        {([['chart', 'Charts'], ['table', 'Table']] as const).map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: view === id }} style={[styles.tab, view === id && styles.tabOn]} onPress={() => { setView(id); setAll(false); }}>
            <Text style={[styles.tabText, view === id && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {hasRealistic ? (
        <>
          <View style={styles.tabs} accessibilityRole="tablist">
            {([['original', 'Original backtest'], ['realistic', 'Realistic result']] as const).map(([id, label]) => (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: kind === id }} style={[styles.tab, kind === id && styles.tabOn]} onPress={() => setKind(id)}>
                <Text style={[styles.tabText, kind === id && styles.tabTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.muted}>
            {kind === 'realistic'
              ? 'The same entries, but each trade is followed on smaller candles and pays the spread. This is closer to what auto trade can earn.'
              : 'The original backtest can show too much profit on strategies with a trailing SL. Compare it with the realistic result.'}
          </Text>
        </>
      ) : null}
      <View style={styles.when}>
        <Text style={[styles.muted, styles.ownText]}>{when || (loading ? 'Loading…' : '')}</Text>
        <View style={{ opacity: loading ? 1 : 0 }}><ActivityIndicator size="small" /></View>
      </View>
      {showOwn && ownError ? <Text style={styles.loss}>Your own trades: {ownError}</Text> : null}
      {error ? <Text style={styles.loss}>{error}</Text> : null}
      {data && !set?.rows.length ? (
        <Text style={styles.muted}>
          {market === 'india'
            ? 'The first India backtest is still running. Results appear here when it is done.'
            : market === 'gold' ? 'Gold strategy results appear after the daily backtest has run on the MT5 account.' : 'Forex results appear after the daily backtest has run.'}
        </Text>
      ) : null}
      {chart && rows.length ? (
        <>
          <StrategyMap rows={traded} selected={chosen} onSelect={pick} several={several} />
          <View style={[styles.row, { minHeight: showOwn ? 178 : 142 }]}>
            {detail ? (
              <>
                <Text style={styles.name}>{detail.name} <Text style={styles.muted}>{detail.market} · {detail.side} · {detail.tf}</Text></Text>
                <View style={styles.facts}>
                  {([
                    ['Net', detail.netText], [market === 'india' ? 'Est. ₹ (2 lots)' : 'P&L $', detail.extra ?? '—'], 
                    ...(showReal ? [['Realistic $', usdText(detail.real)]] : []), ['Win rate', `${detail.winRate.toFixed(1)}%`],
                    ['Profit factor', detail.pf === null ? 'no losses' : detail.pf.toFixed(2)], ['Trades', String(detail.trades)], ['Max drawdown', detail.drawdown ?? '—'],
                    ...(showOwn ? [['Your trades', !own ? '—' : detail.mine?.trades ? `${detail.mine.trades} · ${detail.mine.winRate}% · ${signed(detail.mine.net)} pips` : 'None']] : []),
                  ] as Array<[string, string]>).map(([label, value]) => (
                    <View key={label} style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={styles.stat}>{value}</Text></View>
                  ))}
                </View>
              </>
            ) : <Text style={styles.muted}>Touch a circle or a strategy name to see all its numbers here.</Text>}
          </View>
          {set && lines.some((row) => row.cells) ? (
            <StrategyRace
              key={market} rows={traded} from={set.from} to={set.to} cell={('cell' in set && set.cell) || 'WEEK'} unit={market === 'india' ? 'pts' : 'pips'} several={several}
              note={market === 'india' && several ? 'One index point is not the same size on every index.' : undefined}
            />
          ) : null}
          {set && lines.some((row) => row.cells) ? (
            <StrategyHeatmap
              key={`${market}-${set.from}-${set.to}`} rows={lines} from={set.from} to={set.to} cell={('cell' in set && set.cell) || 'WEEK'} unit={market === 'india' ? 'pts' : 'pips'}
              selected={chosen} onSelect={pick} several={several}
            />
          ) : null}
          {showOwn && own ? (
            <BacktestVersus rows={traded.flatMap((row) => (row.mine?.trades ? [{ key: row.key, name: row.name, backtest: row, mine: row.mine }] : []))} />
          ) : null}
        </>
      ) : null}
      {!chart && rows.length > 1 ? <SortChips options={showOwn ? [...SORTS, ...OWN_SORTS] : SORTS} sort={sort} onSort={setPicked} /> : null}
      {(chart ? [] : shown).map((r) => {
        const color = INDEX_COLORS[r.market];
        return (
          <View key={r.key} style={styles.row}>
            <View style={styles.rowTop}>
              <Text style={styles.name} numberOfLines={1}>{r.name}</Text>
              <Text style={[styles.net, r.net > 0 ? styles.profit : r.net < 0 ? styles.loss : null]}>{r.netText}</Text>
            </View>
            {r.market ? <View style={styles.rowTop}>
              <View style={styles.inline}>
                <Text style={[styles.chip, color ? { color, backgroundColor: alpha(color, 0.15) } : styles.chipPlain]}>{r.market}</Text>
                <Text style={styles.muted}>{r.side} · {r.tf} · {r.trades} trades</Text>
              </View>
              {r.extra ? <Text style={styles.muted}>{r.extra}</Text> : null}
            </View> : <Text style={styles.muted}>No backtest result</Text>}
            {r.market ? <View style={styles.inline}>
              <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, r.winRate)}%` }]} /></View>
              <Text style={styles.stat}>Win {r.winRate.toFixed(1)}%</Text>
              <Text style={styles.stat}>PF {!r.trades ? '—' : r.pf === null ? '∞' : r.pf.toFixed(2)}</Text>
            </View> : null}
            {showReal && r.real !== undefined ? (
              <Text style={styles.muted}>Realistic: <Text style={r.real > 0 ? styles.profit : r.real < 0 ? styles.loss : null}>{usdText(r.real)}</Text> · 0.01 lot, after spread</Text>
            ) : null}
            {showOwn ? (
              <View style={[styles.rowTop, styles.own]}>
                <Text style={[styles.muted, styles.ownText]}>
                  Your trades: {!own ? '—' : r.mine?.trades
                    ? <>{r.mine.trades} · win {r.mine.winRate}% · <Text style={r.mine.net > 0 ? styles.profit : r.mine.net < 0 ? styles.loss : null}>{signed(r.mine.net)} pips</Text></> : 'none'}
                </Text>
                <Text style={[styles.muted, r.mine?.running && styles.profit]}>Auto trade {r.mine?.running ? 'on' : 'off'}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
      {rows.length ? (
        <>
          <View style={styles.actions}>
            {more ? (
              <Pressable accessibilityRole="button" style={styles.btn} onPress={() => setAll(!all)}>
                <Text style={styles.btnText}>{all ? 'Show less' : `Show all ${chart ? traded.length : rows.length}`}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" style={[styles.btn, styles.btnMain]} onPress={open}>
              <Text style={[styles.btnText, styles.btnMainText]}>
                {locked ? 'Upgrade to use' : market === 'india' ? 'Set up India alerts' : 'Open strategies'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.note}>
            {market === 'india' ? '₹ for 2 lots, estimated after charges' : market === 'gold' ? 'XAUUSD MT5 candles, each strategy on its own timeframe' : 'Hourly MT5 candles'}{market === 'india' ? '' : ' · $ for a fixed 0.01 lot, before spread'}{showOwn ? ' · Your trades: all symbols, demo and real accounts together' : ''}. {data?.note ?? ''}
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
    when: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 34 },
    date: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: colors.line },
    dateOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    dateField: { flex: 1, gap: 4 },
    dateInput: { minHeight: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg, color: colors.text },
    own: { paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
    facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
    fact: { width: '50%', gap: 1 },
    factLabel: { color: colors.muted, fontSize: 11 },
    ownText: { flexShrink: 1 },
    row: { gap: 6, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
    rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    name: { color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
    net: { color: colors.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
    chip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 11, fontWeight: '800' },
    chipPlain: { color: colors.text, backgroundColor: colors.line },
    bar: { width: 60, height: 6, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 4, backgroundColor: colors.accent },
    stat: { color: colors.text, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    muted: { color: colors.muted, fontSize: 12 },
    note: { color: colors.quiet, fontSize: 10, lineHeight: 15 },
    profit: { color: colors.accent },
    loss: { color: colors.danger },
    actions: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' },
    btn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
    btnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    btnMain: { backgroundColor: colors.accent, borderColor: colors.accent },
    btnMainText: { color: colors.bg },
  });
}
