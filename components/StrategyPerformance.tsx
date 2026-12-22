import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { alpha } from '@/components/IndiaUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { usePlanAccess } from '@/lib/plan-access';

type IndiaRow = {
  strategyId: string; name: string; side: string; underlying: string; timeframe: number; trades: number; winRate: number;
  profitFactor: number | null; netPoints: number; maxDrawdownPoints: number; estimateInr?: number;
};
type ForexRow = {
  strategyId: string; name: string; side: string; symbol: string; timeframe: string; trades: number; winRate: number;
  profitFactor: number | null; netPips: number; maxDrawdownPips: number;
};
type Performance = {
  india?: { from: string; to: string; rows: IndiaRow[] } | null;
  forex: { from: string; to: string; rows: ForexRow[] } | null;
  /** Backtest strategies (not candlestick) on gold over three months. */
  forexEngine?: { from: string; to: string; rows: ForexRow[] } | null;
  note: string;
};
type Market = 'india' | 'forex' | 'gold';
const TAB: Record<Market, string> = { india: 'India options', forex: 'Forex candles', gold: 'Gold strategies' };
type Row = { key: string; name: string; side: string; market: string; tf: string; trades: number; winRate: number; pf: number | null; net: number; netText: string; extra?: string };

const TOP = 5;
const INDEX_COLORS: Record<string, string> = { NIFTY: '#7fb4ff', BANKNIFTY: '#c49bff', SENSEX: '#ffb36b' };
const num = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 1 });
const signed = (value: number) => `${value >= 0 ? '+' : '−'}${num(Math.abs(value))}`;
const byResult = (a: Row, b: Row) =>
  (b.trades ? (b.pf ?? 99) : -1) - (a.trades ? (a.pf ?? 99) : -1) || b.winRate - a.winRate;

/** Dashboard: backtest results of every India, forex candlestick and gold strategy, best first. */
/** `indiaOnly`: India results only, without the market tabs (an India-only plan). */
export function StrategyPerformance({ indiaOnly = false }: { indiaOnly?: boolean } = {}) {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const access = usePlanAccess();
  const [data, setData] = useState<Performance | null>(null);
  const [error, setError] = useState('');
  const [market, setMarket] = useState<Market>('india');
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiFetch<Performance>('/strategy-performance', { token, skipLoader: true })
      .then((body) => {
        setData(body);
        if (!indiaOnly && !body.india?.rows.length && body.forex?.rows.length) setMarket('forex');
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load strategy results.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const list: Row[] = market === 'india'
      ? (data.india?.rows ?? []).map((r) => ({
        key: `${r.strategyId}-${r.underlying}`, name: r.name, side: r.side === 'BUY' ? 'CE' : r.side === 'SELL' ? 'PE' : 'CE/PE',
        market: r.underlying, tf: `${r.timeframe}m`, trades: r.trades, winRate: r.winRate, pf: r.profitFactor, net: r.netPoints,
        netText: `${signed(r.netPoints)} pts`,
        extra: r.estimateInr === undefined ? undefined : `${r.estimateInr >= 0 ? '+' : '−'}₹${Math.abs(r.estimateInr).toLocaleString('en-IN')}`,
      }))
      : ((market === 'gold' ? data.forexEngine?.rows : data.forex?.rows) ?? []).map((r) => ({
        key: `${r.strategyId}-${r.symbol}`, name: r.name, side: r.side === 'BOTH' ? 'BUY/SELL' : r.side, market: r.symbol, tf: r.timeframe, trades: r.trades,
        winRate: r.winRate, pf: r.profitFactor, net: r.netPips, netText: `${signed(r.netPips)} pips`,
      }));
    return list.sort(byResult);
  }, [data, market]);

  const set = market === 'gold' ? data?.forexEngine : data?.[market];
  const feature = market === 'india' ? 'india_candlestick' : market === 'gold' ? 'auto_trade' : 'candlestick';
  const locked = !access.allows(feature);
  const open = () => (locked
    ? router.push({ pathname: '/(menu)/plan', params: { feature } })
    : router.push(market === 'india' ? '/(menu)/india-strategies' : '/(menu)/forex-strategies'));

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.kicker}>BACKTEST · {market === 'gold' ? 'LAST 3 MONTHS' : 'LAST 1 YEAR'}</Text>
        <Text style={styles.title}>Strategy results</Text>
      </View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {(indiaOnly ? [] : ['india', 'forex', 'gold'] as Market[]).map((id) => (
          <Pressable
            key={id} accessibilityRole="tab" accessibilityState={{ selected: market === id }}
            style={[styles.tab, market === id && styles.tabOn]} onPress={() => { setMarket(id); setAll(false); }}
          >
            <Text style={[styles.tabText, market === id && styles.tabTextOn]}>{TAB[id]}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text style={styles.loss}>{error}</Text> : null}
      {data && !set?.rows.length ? (
        <Text style={styles.muted}>
          {market === 'india'
            ? 'The first India backtest is still running. Results appear here when it is done.'
            : market === 'gold' ? 'Gold strategy results appear after the daily backtest has run on the MT5 account.' : 'Forex results appear after the daily backtest has run.'}
        </Text>
      ) : null}
      {(all ? rows : rows.slice(0, TOP)).map((r) => {
        const color = INDEX_COLORS[r.market];
        return (
          <View key={r.key} style={styles.row}>
            <View style={styles.rowTop}>
              <Text style={styles.name} numberOfLines={1}>{r.name}</Text>
              <Text style={[styles.net, r.net > 0 ? styles.profit : r.net < 0 ? styles.loss : null]}>{r.netText}</Text>
            </View>
            <View style={styles.rowTop}>
              <View style={styles.inline}>
                <Text style={[styles.chip, color ? { color, backgroundColor: alpha(color, 0.15) } : styles.chipPlain]}>{r.market}</Text>
                <Text style={styles.muted}>{r.side} · {r.tf} · {r.trades} trades</Text>
              </View>
              {r.extra ? <Text style={styles.muted}>{r.extra}</Text> : null}
            </View>
            <View style={styles.inline}>
              <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, r.winRate)}%` }]} /></View>
              <Text style={styles.stat}>Win {r.winRate.toFixed(1)}%</Text>
              <Text style={styles.stat}>PF {!r.trades ? '—' : r.pf === null ? '∞' : r.pf.toFixed(2)}</Text>
            </View>
          </View>
        );
      })}
      {set?.rows.length ? (
        <>
          <View style={styles.actions}>
            {rows.length > TOP ? (
              <Pressable accessibilityRole="button" style={styles.btn} onPress={() => setAll(!all)}>
                <Text style={styles.btnText}>{all ? `Show best ${TOP}` : `Show all ${rows.length}`}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" style={[styles.btn, styles.btnMain]} onPress={open}>
              <Text style={[styles.btnText, styles.btnMainText]}>
                {locked ? 'Upgrade to use' : market === 'india' ? 'Set up India alerts' : 'Open strategies'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.note}>
            {set.from} – {set.to}{market === 'india' ? ' · ₹ for 2 lots, estimated after charges' : market === 'gold' ? ' · XAUUSD MT5 candles, each strategy on its own timeframe' : ' · hourly MT5 candles'}. {data!.note}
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
