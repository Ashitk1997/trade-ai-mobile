import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { IndiaStockChart } from '@/components/IndiaStockChart';
import { alpha, Badge, EmptyBox, SectionTitle } from '@/components/IndiaUi';
import { ReportShare } from '@/components/ReportShare';
import { ChatPicker, type TelegramChat } from '@/components/TelegramChatPicker';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useOwnerAccess } from '@/lib/owner-access';
import { apiFetch } from '@/lib/api';
import { indiaFetch, type ReportFile } from '@/lib/india-auto-trade';
import {
  candleTime, countStocks, MONTH_TF, percentText, pickStocks, pickYears, rupees, signalResult, sinceEntry, STOCK_FILTERS, stockExportPath, stockStatus, timeframeName, YEAR_FILTERS, YEAR_SORTS, YEAR_TF,
  type StockAlert, type StockChart, type StockFilter, type StockRow, type StocksOverview, type YearSort,
} from '@/lib/india-stocks';

const REFRESH_MS = 30_000;
const PAGE = 40;
type Tab = 'watch' | 'signals' | 'alerts';

/** Nifty 500 watch: every stock against its Ichimoku cloud, with Telegram alerts. No order is ever placed. */
export default function IndiaStocksScreen() {
  const { telegram } = useOwnerAccess();
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [timeframe, setTimeframe] = useState(1440);
  const [data, setData] = useState<StocksOverview | null>(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('watch');
  const [groups, setGroups] = useState<TelegramChat[]>([]);
  const wanted = useRef(timeframe);

  useEffect(() => {
    if (!token) return;
    apiFetch<TelegramChat[]>('/telegram-group-signals/groups', { token, skipLoader: true })
      .then((rows) => setGroups(Array.isArray(rows) ? rows.map(({ chatId, title }) => ({ chatId: String(chatId), title })) : []))
      .catch(() => setGroups([]));
  }, [token]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const next = await indiaFetch<StocksOverview>(`stocks?timeframe=${timeframe}`, token);
      if (wanted.current !== timeframe) return; // another timeframe was picked meanwhile
      setData(next);
      setError('');
    } catch (problem) {
      if (wanted.current === timeframe) setError(problem instanceof Error ? problem.message : 'Could not load the Nifty 500.');
    }
  }, [token, timeframe]);

  useFocusEffect(
    useCallback(() => {
      wanted.current = timeframe;
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const poll = async () => {
        await load();
        if (active) timer = setTimeout(() => void poll(), REFRESH_MS);
      };
      void poll();
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [load, timeframe]),
  );

  const act = async (path: string, body: unknown) => {
    if (!token) return;
    setBusy(true);
    setActionError('');
    try {
      await indiaFetch(`stocks/${path}`, token, 'PUT', body);
      await load();
    } catch (problem) {
      setActionError(problem instanceof Error ? problem.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {error ? <Text style={styles.loss}>{error}{data ? ' Showing the last known data.' : ''}</Text> : null}
      {actionError ? <Text style={styles.loss} accessibilityLiveRegion="polite">{actionError}</Text> : null}
      {!data && !error ? <ActivityIndicator style={styles.spinner} /> : null}
      {data ? (
        <>
          {!data.planAllowed ? (
            <Card>
              <Text style={styles.title}>The Nifty 500 watch is not in your plan</Text>
              <Text style={styles.muted}>It shows all 500 stocks against their Ichimoku cloud from 15 minutes to one month, the results of the years, and sends Telegram alerts.</Text>
              <PrimaryButton label="See plans" onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: 'india_candlestick' } })} />
            </Card>
          ) : null}
          <View style={styles.wrap}>
            <Badge label="Alerts only" tone="warn" />
            <Badge label={data.upstoxConfigured ? '● Market data on' : '● Market data off'} tone={data.upstoxConfigured ? 'good' : 'bad'} />
          </View>
          {data.barTime ? <Text style={styles.muted}>{data.timeframe === YEAR_TF ? 'Day candles up to' : 'Last closed candle'} {candleTime(data.barTime, data.timeframe)}{data.pricesAt ? ` · prices ${candleTime(data.pricesAt, 1)}` : ''}</Text> : null}
          {data.loading.loaded < data.loading.total ? (
            <Text style={styles.muted}>Reading price history: {data.loading.loaded} of {data.loading.total} stocks. The first time takes about an hour.</Text>
          ) : null}
          {data.loading.error && data.planAllowed ? <Text style={styles.loss}>{data.loading.error}</Text> : null}
          <View style={styles.wrap}>
            {data.timeframes.map((tf) => <Chip key={tf} label={timeframeName(tf)} on={timeframe === tf} onPress={() => setTimeframe(tf)} />)}
            {data.timeframe !== timeframe ? <ActivityIndicator /> : null}
          </View>
          <View style={styles.wrap} accessibilityRole="tablist">
            {([['watch', 'Watch'], ['signals', 'Signals'], ['alerts', 'Telegram alerts']] as [Tab, string][]).filter(([id]) => id !== 'alerts' || telegram).map(([id, label]) => (
              <Chip key={id} label={label} on={tab === id} onPress={() => setTab(id)} />
            ))}
          </View>
          {tab === 'watch' ? <Watch key={data.timeframe === YEAR_TF ? 'year' : 'cloud'} data={data} busy={busy} token={token} onStar={(symbol, starred) => void act('stars', { symbol, starred })} /> : null}
          {tab === 'signals' ? <Signals data={data} token={token} /> : null}
          {tab === 'alerts' && telegram ? (
            <>
              {!data.telegramConfigured ? <Text style={styles.loss}>Telegram is not set up on the server yet. Alerts cannot be sent.</Text> : null}
              <Hint>One message for each candle that closes with news: new BUY, and when to leave.</Hint>
              {!data.defaultChatId ? <Hint>No default group yet. Pick a group below, or set the default under Index Strategies.</Hint> : null}
              {data.alerts.map((row) => (
                <AlertCard
                  key={`${row.timeframe}-${row.telegramChatId}`} row={row} groups={groups} busy={busy} allowed={data.planAllowed}
                  onSave={(change) => void act('alerts', { timeframe: row.timeframe, ...change })}
                />
              ))}
              <Hint>SELL is information only: shares cannot be sold short and kept overnight. 15m and 30m bring many messages over 500 stocks; starred stocks only keeps it quiet. 1W comes after the last trading day of the week and 1M after that of the month; when that weekday is a holiday, on the next trading day.</Hint>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on && styles.chipOn]} onPress={onPress}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Watch({ data, busy, token, onStar }: {
  data: StocksOverview; busy: boolean; token: string | null; onStar: (symbol: string, starred: boolean) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<YearSort>('up');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState('');
  const stars = useMemo(() => new Set(data.stars), [data.stars]);
  const years = data.timeframe === YEAR_TF;
  const rows = useMemo(
    () => (years ? pickYears(data.stocks, filter, stars, search, '', sort) : pickStocks(data.stocks, filter, stars, search)),
    [data.stocks, filter, stars, search, sort, years],
  );
  if (!data.stocks.length) return null;
  return (
    <>
      <View style={styles.wrap}>
        {(years ? YEAR_FILTERS : STOCK_FILTERS).map(([id, label]) => (
          <Chip key={id} label={`${label} ${countStocks(data.stocks, id, stars)}`} on={filter === id} onPress={() => { setFilter(id); setLimit(PAGE); }} />
        ))}
      </View>
      <TextInput
        style={styles.input} value={search} onChangeText={setSearch} placeholder="Symbol or company" placeholderTextColor={colors.muted}
        autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search stocks"
      />
      {years ? (
        <>
          <View style={styles.wrap}>{YEAR_SORTS.map(([id, label]) => <Chip key={id} label={label} on={sort === id} onPress={() => setSort(id)} />)}</View>
          <Hint>Price change only, without dividends. A dash: not listed the whole year. No signals here: the cloud needs 81 candles, and no stock has 81 years. A stock opens its monthly chart.</Hint>
        </>
      ) : null}
      <SectionTitle title={years ? 'Results by year' : 'Stocks'} count={rows.length} />
      <ReportShare
        title="Nifty 500 watch" label="Download / share this list" formats={['pdf', 'csv']} disabled={!token || !rows.length}
        load={(format) => indiaFetch<ReportFile>(stockExportPath({ list: 'watch', timeframe: data.timeframe, filter, search, ...(years ? { sort } : {}) }, format), token ?? '')}
      />
      {rows.length === 0 ? <EmptyBox>No stock matches.</EmptyBox> : null}
      {rows.slice(0, limit).map((row) => (
        <StockCard
          key={row.symbol} row={row} data={data} token={token} starred={stars.has(row.symbol)} busy={busy} open={open === row.symbol}
          onOpen={() => setOpen(open === row.symbol ? '' : row.symbol)} onStar={onStar}
        />
      ))}
      {rows.length > limit ? <PrimaryButton label={`Show more (${rows.length - limit})`} variant="ghost" onPress={() => setLimit(limit + PAGE)} /> : null}
    </>
  );
}

function StockCard({ row, data, token, starred, busy, open, onOpen, onStar }: {
  row: StockRow; data: StocksOverview; token: string | null; starred: boolean; busy: boolean; open: boolean;
  onOpen: () => void; onStar: (symbol: string, starred: boolean) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const status = stockStatus(row.view);
  const signal = row.view?.signal;
  const gain = sinceEntry(row);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Pressable style={styles.grow} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onOpen}>
          <Text style={styles.title}>{row.symbol}</Text>
          <Text style={styles.small} numberOfLines={1}>{row.name}</Text>
        </Pressable>
        <View style={styles.right}>
          <Text style={styles.title}>{rupees(row.price)}</Text>
          {row.changePercent === undefined ? null : <Text style={row.changePercent < 0 ? styles.loss : styles.profit}>{percentText(row.changePercent)}</Text>}
        </View>
        <Pressable
          style={styles.star} disabled={busy} accessibilityRole="button" accessibilityLabel={`${starred ? 'Unstar' : 'Star'} ${row.symbol}`}
          onPress={() => onStar(row.symbol, !starred)}
        >
          <Text style={[styles.starText, starred && styles.starOn]}>{starred ? '★' : '☆'}</Text>
        </Pressable>
      </View>
      {data.timeframe === YEAR_TF ? <YearResults row={row} /> : <View style={styles.wrap}>
        <Badge label={status.label} tone={status.tone} />
        {signal ? <Badge label={`${signal.side}${signal.parts ? ` · ${signal.parts}/3 booked` : ''}`} tone={signal.side === 'BUY' ? 'good' : 'bad'} /> : null}
      </View>}
      {signal ? (
        <Text style={styles.muted}>
          Entry {rupees(signal.entry)} · SL {rupees(signal.stopLoss)}{gain === undefined ? '' : ` · ${percentText(gain)}`} · {candleTime(signal.barTime, data.timeframe)}
        </Text>
      ) : null}
      {open ? <Chart symbol={row.symbol} timeframe={data.timeframe === YEAR_TF ? MONTH_TF : data.timeframe} barTime={data.barTime} token={token} /> : null}
    </View>
  );
}

function YearResults({ row }: { row: StockRow }) {
  const styles = useThemedStyles(createStyles);
  const { year } = row;
  if (!year) return <Text style={styles.muted}>No results yet.</Text>;
  const now = Number(new Date(Date.now() + 19_800_000).toISOString().slice(0, 4)); // India's year
  return (
    <>
      <View style={styles.wrap}>
        {[year.change, ...year.years].map((value, i) => (
          <View key={now - i} style={styles.yearCell}>
            <Text style={styles.small}>{now - i}{i ? '' : ' so far'}</Text>
            <Text style={value === undefined || value === null ? styles.muted : value < 0 ? styles.loss : styles.profit}>
              {value === undefined || value === null ? '—' : percentText(value)}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.muted}>52W high {rupees(year.high)} ({percentText(year.fromHigh)}) · low {rupees(year.low)} ({percentText(year.fromLow)})</Text>
    </>
  );
}

function Chart({ symbol, timeframe, barTime, token }: { symbol: string; timeframe: number; barTime: number; token: string | null }) {
  const styles = useThemedStyles(createStyles);
  const [chart, setChart] = useState<StockChart | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!token) return;
    let active = true;
    indiaFetch<StockChart>(`stocks/chart/${encodeURIComponent(symbol)}?timeframe=${timeframe}`, token)
      .then((next) => { if (active) { setChart(next); setError(''); } })
      .catch((problem) => { if (active) setError(problem instanceof Error ? problem.message : 'Could not load the chart.'); });
    return () => { active = false; };
  }, [symbol, timeframe, barTime, token]);
  if (error) return <Text style={styles.loss}>{error}</Text>;
  return chart ? <IndiaStockChart chart={chart} /> : <ActivityIndicator />;
}

function Signals({ data, token }: { data: StocksOverview; token: string | null }) {
  const styles = useThemedStyles(createStyles);
  return (
    <>
      <SectionTitle title={`Newest signals on ${timeframeName(data.timeframe)}`} count={data.signals.length} />
      <ReportShare
        title="Nifty 500 signals" label="Download / share signals" formats={['pdf', 'csv']} disabled={!token || !data.signals.length}
        load={(format) => indiaFetch<ReportFile>(stockExportPath({ list: 'signals', timeframe: data.timeframe }, format), token ?? '')}
      />
      {data.signals.length === 0 ? <EmptyBox>{data.timeframe === YEAR_TF ? 'The year shows results only. Pick another timeframe for signals.' : 'No signal yet.'}</EmptyBox> : null}
      {data.signals.map((s) => (
        <View key={`${s.symbol}-${s.barTime}`} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.title}>{s.symbol}</Text>
            <Badge label={s.side} tone={s.side === 'BUY' ? 'good' : 'bad'} />
          </View>
          <Text style={styles.muted}>Entry {rupees(s.entry)} · SL {rupees(s.stopLoss)}{s.exitPrice === undefined ? '' : ` · exit ${rupees(s.exitPrice)}`}</Text>
          <View style={styles.row}>
            <Text style={styles.small}>{candleTime(s.barTime, data.timeframe)} · {signalResult(s)}</Text>
            {s.percent === undefined ? null : <Text style={s.percent < 0 ? styles.loss : styles.profit}>{percentText(s.percent)}</Text>}
          </View>
        </View>
      ))}
      {data.signals.length ? <Hint>Entry is the close of the signal candle. The exit is the opposite cloud cross or the SL; the result is before charges.</Hint> : null}
    </>
  );
}

function AlertCard({ row, groups, busy, allowed, onSave }: {
  row: StockAlert; groups: TelegramChat[]; busy: boolean; allowed: boolean; onSave: (change: Partial<StockAlert>) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const [chat, setChat] = useState(row.telegramChatId);
  const name = timeframeName(row.timeframe);
  return (
    <View style={styles.card}>
      <Toggle label={`${name} alerts`} strong value={row.enabled} disabled={busy || (!allowed && !row.enabled)} onChange={(enabled) => onSave({ enabled })} />
      <Toggle label="Starred stocks only" value={row.starredOnly} disabled={busy} onChange={(starredOnly) => onSave({ starredOnly })} />
      <Toggle label="SELL too (information)" value={row.withSell} disabled={busy} onChange={(withSell) => onSave({ withSell })} />
      <ChatPicker value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label={`Telegram group for ${name}`} />
      {chat.trim() !== row.telegramChatId ? <PrimaryButton label="Save group" disabled={busy} onPress={() => onSave({ telegramChatId: chat.trim() })} /> : null}
      {row.lastError ? <Text style={styles.loss}>{row.lastError}</Text> : null}
    </View>
  );
}

function Toggle({ label, value, disabled, strong, onChange }: {
  label: string; value: boolean; disabled: boolean; strong?: boolean; onChange: (value: boolean) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <Text style={strong ? styles.title : styles.muted}>{label}</Text>
      <Switch value={value} disabled={disabled} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  yearCell: { minWidth: 84, gap: 2 },
  spinner: { marginVertical: 30 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  grow: { flex: 1, minHeight: 40, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  card: { gap: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: alpha(colors.muted, 0.25) },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 13 },
  small: { color: colors.muted, fontSize: 11 },
  profit: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  loss: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: alpha(colors.muted, 0.3) },
  chipOn: { borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.15) },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: colors.accent },
  input: { minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: alpha(colors.muted, 0.3), paddingHorizontal: 12, color: colors.text },
  star: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  starText: { color: colors.muted, fontSize: 20 },
  starOn: { color: '#e7b66c' },
});
