import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { IndiaTrailFields, TRAIL_OFF, trailSettings, trailValid } from '@/components/IndiaTrailFields';
import { Card, Hint, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { exitLabel, indiaFetch, istTime, rupees, type IndiaOverview, type IndiaStrategy, trailText, type TrailSettings } from '@/lib/india-auto-trade';

type Summary = {
  setups: number; trades: number; noData: number; wins: number; winRate: number;
  gross: number; charges: number; net: number; profitFactor: number | null; maxDrawdown: number;
  /** Missing in backtests from before these were counted. */
  target1Hits?: number; exits?: Record<string, number>;
  /** Only in POINTS: about what the chosen lots made in rupees. */
  estimate?: number; estimateDrawdown?: number;
};
/** POINTS: no option prices were available, so results are index points instead of rupees. */
type Unit = 'RUPEES' | 'POINTS';
type Trade = {
  spotStop: number; spotTarget: number; previousHigh?: number; previousLow?: number;
  /** About the option's price when the index is at that level. */
  stopPremium?: number; target1Premium?: number; targetPremium?: number;
  entryAt: number; exitAt: number; exitReason: string; optionType: string; strike: number; points: number; quantity?: number;
  entryPrice?: number; exitPrice?: number; net?: number; spotTarget1?: number; target1At?: number; target1Price?: number;
  estimate?: number;
};
type Month = { month: string; trades: number; net: number; estimate?: number };
/** One strategy on one index. */
type Item = TrailSettings & {
  strategyId: string; underlying: string; timeframe: number; slBufferPoints: number;
  lotSize?: number; summary?: Summary; months?: Month[];
};
type Backtest = {
  _id: string; items: Item[]; lots: number;
  from: string; to: string; status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'; active: boolean; progress: number;
  unit: Unit; error?: string;
  /** All items together. */
  summary?: Summary; months?: Month[];
};

const REFRESH_MS = 3_000;
const PAGE = 50;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PERIODS = [{ value: 30, label: '1 month' }, { value: 90, label: '3 months' }, { value: 182, label: '6 months' }, { value: 365, label: '1 year' }];
const STATUS = { QUEUED: 'Waiting to start', RUNNING: 'Running', DONE: 'Done', FAILED: 'Failed', CANCELLED: 'Cancelled' };
/** A date in India, `days` before today, as YYYY-MM-DD. */
const daysAgo = (days: number) => new Date(Date.now() + 19_800_000 - days * 86_400_000).toISOString().slice(0, 10);
const time = (seconds: number) => istTime(new Date(seconds * 1000).toISOString());
const amount = (value: number, unit: Unit) => (unit === 'POINTS'
  ? `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })} pts` : rupees(value));
/** An index level with about what the option costs there. */
const level = (index: number, premium?: number) => (premium === undefined ? `index ${index}` : `≈ ₹${premium} (index ${index})`);
const message = (error: unknown) => (error instanceof Error ? error.message : 'Request failed.');

export function IndiaBacktest({ data, token }: { data: IndiaOverview; token: string }) {
  const styles = useThemedStyles(createStyles);
  const { strategies, underlyings, timeframes } = data.options;
  const [strategyIds, setStrategyIds] = useState(() => strategies.slice(0, 1).map((s) => s.id));
  const [chosenIndices, setChosenIndices] = useState(() => underlyings.slice(0, 1));
  const [timeframe, setTimeframe] = useState(timeframes.includes(15) ? 15 : timeframes[0]);
  const [lots, setLots] = useState('2');
  /** Only what the user typed; the others use the strategy's suggested buffer. */
  const [buffers, setBuffers] = useState<Record<string, string>>({});
  const [trail, setTrail] = useState(TRAIL_OFF);
  const [rows, setRows] = useState<Backtest[]>([]);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [detail, setDetail] = useState<Backtest | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [from, setFrom] = useState(() => daysAgo(90));
  const [to, setTo] = useState(() => daysAgo(1));

  const runningId = rows.find((row) => row.active)?._id;
  const tone = (value: number) => (value > 0 ? styles.profit : value < 0 ? styles.loss : null);
  const itemName = (item: Item) =>
    `${strategies.find((s) => s.id === item.strategyId)?.name ?? item.strategyId} · ${item.underlying} ${item.timeframe}m${item.trailDistanceR === undefined ? '' : ' · trail'}`;
  const name = (row: Backtest) => {
    if (row.items.length === 1) return itemName(row.items[0]);
    const count = new Set(row.items.map((item) => item.strategyId)).size;
    return `${count} ${count === 1 ? 'strategy' : 'strategies'} · ${[...new Set(row.items.map((item) => item.underlying))].join(', ')}`;
  };

  const chosen = strategies.filter((s) => strategyIds.includes(s.id));
  const frameOf = (s: IndiaStrategy) => (s.timeframes && !s.timeframes.includes(timeframe) ? s.timeframes[0] : timeframe);
  const bufferOf = (s: IndiaStrategy) => buffers[s.id] ?? String(s.defaultSlBuffer ?? 5);
  const evenLots = chosen.some((s) => s.evenLots);

  const load = useCallback(async () => {
    try {
      setRows(await indiaFetch<Backtest[]>('backtests', token));
    } catch (problem) {
      setError(message(problem));
    }
  }, [token]);

  const tokenExpiresAt = data.account?.tokenExpiresAt;
  useEffect(() => {
    indiaFetch<{ unit: Unit | null }>('backtests/unit', token).then((result) => setUnit(result.unit)).catch(() => undefined);
  }, [token, tokenExpiresAt]);

  // Keeps asking only while a backtest runs and this screen is in front.
  useFocusEffect(
    useCallback(() => {
      void load();
      if (!runningId) return undefined;
      const timer = setInterval(() => void load(), REFRESH_MS);
      return () => clearInterval(timer);
    }, [load, runningId]),
  );

  async function act(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError('');
    try {
      await work();
      await load();
      return true;
    } catch (problem) {
      setError(message(problem));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    const started = await act(() => indiaFetch('backtests', token, 'POST', {
      strategies: chosen.map((s) => ({ strategyId: s.id, timeframe: frameOf(s), slBufferPoints: Number(bufferOf(s)), ...trailSettings(trail) })),
      underlyings: chosenIndices, lots: Number(lots), from: from.trim(), to: to.trim(),
    }));
    if (started) setVisible(false);
  }

  const valid = chosen.length > 0 && chosenIndices.length > 0 && trailValid(trail)
    && /^[1-9]\d*$/.test(lots.trim()) && (!evenLots || Number(lots) % 2 === 0)
    && chosen.every((s) => /^\d+(\.\d+)?$/.test(bufferOf(s).trim()))
    && DAY.test(from.trim()) && DAY.test(to.trim());

  return (
    <>
      <Hint>
        Runs one or more strategies on past prices with the same rules as live paper trading. A long period can take several minutes; you
        can leave this screen. Past results do not promise future profit.
      </Hint>
      {error ? <Text style={styles.loss} accessibilityLiveRegion="polite">{error}</Text> : null}
      {!visible ? (
        <PrimaryButton
          label={runningId ? 'A backtest is running' : 'New backtest'}
          disabled={busy || Boolean(runningId) || !unit || !data.planAllowed}
          onPress={() => setVisible(true)}
        />
      ) : (
        <Card>
          <Text style={styles.cardTitle}>New backtest</Text>
          <MultiChips
            label="Strategies" chosen={strategyIds} onChange={setStrategyIds}
            options={strategies.map((s) => ({ value: s.id, label: `${s.name}${s.side === 'BUY' ? ' (CE)' : s.side === 'SELL' ? ' (PE)' : ''}` }))}
          />
          <MultiChips label="Indices" chosen={chosenIndices} onChange={setChosenIndices} options={underlyings.map((u) => ({ value: u, label: u }))} />
          {chosen.some((s) => !s.timeframes) ? (
            <Chips label="Timeframe" value={timeframe} onChange={setTimeframe} options={timeframes.map((t) => ({ value: t, label: `${t} min` }))} />
          ) : null}
          <Chips
            label="Period up to yesterday"
            value={to === daysAgo(1) ? PERIODS.find((p) => from === daysAgo(p.value))?.value ?? 0 : 0}
            onChange={(days) => { setFrom(daysAgo(days)); setTo(daysAgo(1)); }}
            options={PERIODS}
          />
          <View style={styles.actions}>
            <Field label="From (YYYY-MM-DD)" value={from} onChange={setFrom} />
            <Field label="To (at most 1 year)" value={to} onChange={setTo} />
          </View>
          <View style={styles.actions}>
            <Field label={evenLots ? 'Lots (2, 4, 6…)' : 'Lots'} value={lots} onChange={setLots} keyboardType="number-pad" />
          </View>
          {chosen.map((s) => (
            <View key={s.id} style={styles.field}>
              <View style={styles.actions}>
                <Field
                  label={`SL buffer (points): ${s.name}, ${frameOf(s)} min`} value={bufferOf(s)} keyboardType="decimal-pad"
                  onChange={(value) => setBuffers((current) => ({ ...current, [s.id]: value }))}
                />
              </View>
              {s.expiryDayOnly?.some((u) => chosenIndices.includes(u)) ? (
                <Text style={styles.muted}>{s.expiryDayOnly.join(', ')}: trades only on expiry day</Text>
              ) : null}
            </View>
          ))}
          <IndiaTrailFields value={trail} onChange={setTrail} />
          <View style={styles.actions}>
            <PrimaryButton fill label="Cancel" variant="ghost" disabled={busy} onPress={() => setVisible(false)} />
            <PrimaryButton fill label="Run" loading={busy} disabled={busy || !valid} onPress={() => void start()} />
          </View>
        </Card>
      )}
      {unit === 'POINTS' ? (
        <Hint>The result is in index points with an estimated P&L for your lots, from calculated option prices. Real old option prices need a broker login with a data plan (at Dhan the paid Data API); this is optional.</Hint>
      ) : null}
      {unit === null ? <Hint>Connect a broker to run a backtest.</Hint> : null}

      {rows.map((row) => (
        <Card key={row._id}>
          <View style={styles.row}>
            <Text style={styles.cardTitle}>{name(row)}</Text>
            {row.summary && (row.unit === 'RUPEES' || oneIndex(row.items)) ? (
              <Text style={[styles.cardTitle, tone(row.summary.net)]}>{amount(row.summary.net, row.unit)}</Text>
            ) : null}
          </View>
          <Text style={styles.text}>
            {row.from} to {row.to} · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}
          </Text>
          {row.summary ? (
            <Text style={styles.text}>Trades {row.summary.trades} · win rate {row.summary.winRate}%{row.unit === 'POINTS' ? '' : ' · after charges'}</Text>
          ) : (
            <Text style={styles.text}>{STATUS[row.status]}{row.status === 'RUNNING' ? ` ${row.progress}%` : ''}</Text>
          )}
          {row.summary?.estimate === undefined ? null : (
            <Text style={[styles.text, tone(row.summary.estimate)]}>Estimated P&L {rupees(row.summary.estimate)}</Text>
          )}
          {row.status === 'FAILED' && row.error ? <Text style={styles.loss}>{row.error}</Text> : null}
          <View style={styles.actions}>
            {row.status === 'DONE' ? (
              <PrimaryButton
                fill label={detail?._id === row._id ? 'Hide' : 'View'} variant="ghost" disabled={busy}
                onPress={() => (detail?._id === row._id
                  ? setDetail(null)
                  : void act(async () => setDetail(await indiaFetch<Backtest>(`backtests/${row._id}`, token))))}
              />
            ) : null}
            <PrimaryButton
              fill label={row.active ? 'Cancel' : 'Delete'} variant="ghost" disabled={busy}
              onPress={() => void act(() => indiaFetch(`backtests/${row._id}`, token, 'DELETE'))}
            />
          </View>
          {detail?._id === row._id && detail.summary ? <RunReport run={detail} token={token} itemName={itemName} /> : null}
        </Card>
      ))}
    </>
  );
}

/** Points of different indices cannot be added: one NIFTY point is not one SENSEX point. */
const oneIndex = (items: Item[]) => new Set(items.map((item) => item.underlying)).size === 1;

/** One run: every strategy and index, best first, by month, and the trades of the one that is opened. */
function RunReport({ run, token, itemName }: { run: Backtest; token: string; itemName: (item: Item) => string }) {
  const styles = useThemedStyles(createStyles);
  const single = run.items.length === 1;
  const [open, setOpen] = useState(single ? 0 : -1);
  const [trades, setTrades] = useState<Record<number, Trade[]>>({});
  const [error, setError] = useState('');
  useEffect(() => {
    if (open < 0 || trades[open]) return;
    setError('');
    indiaFetch<{ trades: Trade[] }>(`backtests/${run._id}/trades/${open}`, token)
      .then((result) => setTrades((current) => ({ ...current, [open]: result.trades })))
      .catch((problem: unknown) => setError(message(problem)));
  }, [open, run._id, token, trades]);

  const report = (index: number) => {
    if (error) return <Text style={styles.loss}>{error}</Text>;
    if (!trades[index]) return <Text style={styles.muted}>Loading trades…</Text>;
    const item = run.items[index];
    return <Report key={index} run={run} item={item} summary={item.summary!} trades={trades[index]} />;
  };
  if (single) return report(0);

  const inRupees = run.unit === 'RUPEES' || run.items.every((item) => item.summary?.estimate !== undefined || !item.summary?.trades);
  const estimated = run.unit === 'POINTS' && inRupees;
  const value = (row: { net: number; estimate?: number }) => (estimated ? row.estimate ?? 0 : row.net);
  const money = (number: number) => `${estimated ? '≈ ' : ''}${inRupees ? rupees(number) : amount(number, run.unit)}`;
  const drawdown = (summary: Summary) => (estimated ? summary.estimateDrawdown ?? 0 : summary.maxDrawdown);
  const canAdd = inRupees || oneIndex(run.items);
  const tone = (number: number) => (number > 0 ? styles.profit : number < 0 ? styles.loss : null);
  const rows = run.items.map((item, index) => ({ item, index, summary: item.summary! })).sort((a, b) => value(b.summary) - value(a.summary));

  return (
    <>
      <Hint>
        {`Best result first. The total is the result if all of these had traded at the same time.${estimated
          ? ' Amounts marked with ≈ are estimated from calculated option prices, after charges; the real result is probably lower.' : ''}`}
      </Hint>
      {rows.map(({ item, index, summary }) => (
        <View key={index} style={styles.trade}>
          <View style={styles.row}>
            <Text style={styles.text}>{itemName(item)}</Text>
            <Text style={[styles.text, tone(value(summary))]}>{money(value(summary))}</Text>
          </View>
          <Text style={styles.muted}>
            Trades {summary.trades} · win rate {summary.winRate}% · max drawdown {money(drawdown(summary))} · SL buffer {item.slBufferPoints} pts
          </Text>
          <PrimaryButton label={open === index ? 'Hide' : 'View'} variant="ghost" onPress={() => setOpen(open === index ? -1 : index)} />
          {open === index ? report(index) : null}
        </View>
      ))}
      {canAdd && run.summary ? (
        <View style={styles.trade}>
          <View style={styles.row}>
            <Text style={styles.cardTitle}>Total</Text>
            <Text style={[styles.cardTitle, tone(value(run.summary))]}>{money(value(run.summary))}</Text>
          </View>
          <Text style={styles.muted}>
            Trades {run.summary.trades} · win rate {run.summary.winRate}% · max drawdown {money(drawdown(run.summary))}
          </Text>
          {run.months?.map((row) => (
            <View key={row.month} style={styles.row}>
              <Text style={styles.text}>{row.month} · {row.trades} trades</Text>
              <Text style={[styles.text, tone(value(row))]}>{money(value(row))}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

function Report({ run, item, summary, trades }: { run: Backtest; item: Item; summary: Summary; trades: Trade[] }) {
  const styles = useThemedStyles(createStyles);
  const [shown, setShown] = useState(PAGE);
  const tone = (value: number) => (value > 0 ? styles.profit : value < 0 ? styles.loss : null);
  const points = run.unit === 'POINTS';
  const twoTargets = trades.some((t) => t.spotTarget1 !== undefined);
  const { exits } = summary;
  const stats: [string, string][] = [
    ...(item.trailDistanceR === undefined ? [] : [['SL trail', trailText(item)]] as [string, string][]),
    ...(item.lotSize ? [['Quantity', `${run.lots} × ${item.lotSize} = ${run.lots * item.lotSize}`]] as [string, string][] : []),
    ['Winning trades', String(summary.wins)],
    ['Losing trades', String(summary.trades - summary.wins)],
    ...(points ? [] : [['Before charges', rupees(summary.gross)], ['Charges', rupees(summary.charges)]] as [string, string][]),
    ['Profit factor', summary.profitFactor === null ? '—' : String(summary.profitFactor)],
    ['Max drawdown', amount(summary.maxDrawdown, run.unit)],
    ...(summary.estimateDrawdown === undefined ? [] : [['Max drawdown (estimated)', rupees(summary.estimateDrawdown)]] as [string, string][]),
    ...(exits ? [
      ...(twoTargets ? [['TP1 hit', String(summary.target1Hits ?? 0)]] : []),
      [twoTargets ? 'TP2 hit' : 'Target hit', String(exits.TARGET ?? 0)],
      ['Stop loss hit', String(exits.STOP_LOSS ?? 0)],
      ...(twoTargets ? [['Breakeven hit', String(exits.BREAKEVEN ?? 0)]] : []),
      ...(item.trailDistanceR !== undefined || exits.TRAILING_STOP ? [['Trailing SL hit', String(exits.TRAILING_STOP ?? 0)]] : []),
      ['Closed at 3:15', String(exits.SQUARE_OFF ?? 0)],
    ] as [string, string][] : []),
  ];
  return (
    <>
      <View style={styles.stats}>
        {stats.map(([label, value]) => (
          <View key={label} style={styles.stat}>
            <Text style={styles.muted}>{label}</Text>
            <Text style={styles.statValue}>{value}</Text>
          </View>
        ))}
      </View>
      {summary.noData > 0 ? (
        <Text style={styles.loss}>Trades without price data, not in these totals: {summary.noData}</Text>
      ) : null}
      <Hint>
        {`${summary.setups} setups were found; the others never reached the entry. ${points
          ? 'Points show how far the index moved for or against each trade. Option prices marked with ≈ are calculated from the index, India VIX and the days left to expiry; they are usually within 10 to 15 percent of the real ones. The estimated P&L uses them, after charges. Expect the real result to be lower: in a check against real prices the calculated one was too good, and it is least certain on expiry days. A broker login with a data plan gives real option prices.'
          : `Every trade uses today's lot size (${item.lotSize}) and charges.`} Prices are checked per minute: if stop loss and target fall in the same minute, the stop loss counts. Slippage is not included.${twoTargets
          ? ' Half is sold at TP1 and the stop loss then moves to the entry; points are the average of both halves.' : ''}`}
      </Hint>
      {item.months?.map((row) => (
        <View key={row.month} style={styles.row}>
          <Text style={styles.text}>{row.month} · {row.trades} trades</Text>
          <Text style={[styles.text, tone(row.net)]}>{amount(row.net, run.unit)}{row.estimate === undefined ? '' : ` · ≈ ${rupees(row.estimate)}`}</Text>
        </View>
      ))}
      {trades.slice(0, shown).map((t, i) => (
        <View key={i} style={styles.trade}>
          <View style={styles.row}>
            <Text style={styles.text}>{t.strike} {t.optionType} · {exitLabel(t.exitReason, t.target1At !== undefined)}</Text>
            <Text style={[styles.text, tone((points ? t.points : t.net) ?? 0)]}>
              {points ? `${amount(t.points, 'POINTS')}${t.estimate === undefined ? '' : ` · ≈ ${rupees(t.estimate)}`}` : t.net === undefined ? 'No data' : rupees(t.net)}
            </Text>
          </View>
          <Text style={styles.muted}>
            {time(t.entryAt)} to {time(t.exitAt)}
            {t.quantity === undefined ? '' : ` · qty ${t.quantity}`}
          </Text>
          {t.entryPrice === undefined ? null : (
            <Text style={styles.text}>
              {`ATM premium ${points ? '≈ ' : ''}₹${t.entryPrice} → ${t.target1Price === undefined ? '' : `₹${t.target1Price} / `}₹${t.exitPrice}`}
            </Text>
          )}
          <Text style={styles.muted}>
            {`SL ${level(t.spotStop, t.stopPremium)} · ${t.spotTarget1 === undefined
              ? 'TP' : `TP1 ${level(t.spotTarget1, t.target1Premium)} · TP2`} ${level(t.spotTarget, t.targetPremium)}`}
          </Text>
          {t.previousHigh === undefined ? null : (
            <Text style={styles.muted}>Previous day high {t.previousHigh} · low {t.previousLow}</Text>
          )}
        </View>
      ))}
      {trades.length > shown ? (
        <PrimaryButton label={`Show more (${trades.length - shown} left)`} variant="ghost" onPress={() => setShown(shown + PAGE)} />
      ) : null}
    </>
  );
}

function Field({ label, value, onChange, keyboardType }: {
  label: string; value: string; onChange: (value: string) => void; keyboardType?: 'number-pad' | 'decimal-pad';
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fieldHalf}>
      <Text style={styles.muted}>{label}</Text>
      <TextInput
        accessibilityLabel={label} style={styles.input} keyboardType={keyboardType ?? 'numbers-and-punctuation'}
        value={value} onChangeText={onChange}
      />
    </View>
  );
}

/** Like Chips, but any number can be on. */
function MultiChips({ label, options, chosen, onChange }: {
  label: string; options: { value: string; label: string }[]; chosen: string[]; onChange: (values: string[]) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const values = options.map((option) => option.value);
  const all = chosen.length === values.length;
  const toggle = (value: string) => onChange(values.filter((one) => (one === value ? !chosen.includes(one) : chosen.includes(one))));
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label}</Text>
      <View style={styles.chips}>
        {[{ value: '', label: 'Select all' }, ...options].map((option) => {
          const checked = option.value ? chosen.includes(option.value) : all;
          return (
            <Pressable
              key={option.value} accessibilityRole="checkbox" accessibilityState={{ checked }}
              style={[styles.chip, checked && styles.chipOn]}
              onPress={() => (option.value ? toggle(option.value) : onChange(all ? [] : values))}
            >
              <Text style={[styles.chipText, checked && styles.chipTextOn]}>{checked ? '✓ ' : ''}{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Chips<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value} accessibilityRole="button" accessibilityState={{ selected }}
              style={[styles.chip, selected && styles.chipOn]} onPress={() => onChange(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    text: { color: colors.text, fontSize: 13, lineHeight: 19, flexShrink: 1 },
    muted: { color: colors.muted, fontSize: 12 },
    profit: { color: colors.accent },
    loss: { color: colors.danger },
    stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
    stat: { width: '50%', gap: 2 },
    statValue: { color: colors.text, fontSize: 16, fontWeight: '700' },
    trade: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, gap: 2 },
    actions: { flexDirection: 'row', gap: 10 },
    field: { gap: 6 },
    fieldHalf: { flex: 1, gap: 6, justifyContent: 'flex-end' },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20,
    },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    chipText: { color: colors.muted, fontSize: 13 },
    chipTextOn: { color: colors.accent, fontWeight: '600' },
  });
}
