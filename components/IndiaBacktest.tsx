import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FvgFields } from '@/components/FvgFields';
import { StopField } from '@/components/StopField';
import { SlTrailField, slTrailBuiltIn } from '@/components/SlTrailField';
import { TargetField } from '@/components/TargetField';
import { fvgFromIndia } from '@/lib/fvg-options';
import { IchimokuFields, ichimokuValid } from '@/components/IchimokuFields';
import { IndiaTrailFields, TRAIL_OFF, trailSettings, trailValid } from '@/components/IndiaTrailFields';
import { Badge, type BadgeTone } from '@/components/IndiaUi';
import { ReportShare } from '@/components/ReportShare';
import { Hint, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { changedOptions, ICHIMOKU_DEFAULT, stopValid, toOptions, type StrategyOptions } from '@/lib/ichimoku-options';
import {
  exitLabel, indiaFetch, istTime, rupees, type IndiaOverview, type IndiaStrategy, type ReportFile, trailText, type TrailSettings,
} from '@/lib/india-auto-trade';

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
  spotStop: number; spotTarget?: number; previousHigh?: number; previousLow?: number;
  /** About the option's price when the index is at that level. */
  stopPremium?: number; target1Premium?: number; targetPremium?: number;
  entryAt: number; exitAt: number; exitReason: string; optionType: string; strike: number; points: number; quantity?: number;
  entryPrice?: number; exitPrice?: number; net?: number; spotTarget1?: number; target1At?: number; target1Price?: number;
  /** Sold in parts, in order. Older backtests have no lots: one third each. */
  parts?: Array<{ at: number; spot: number; reason: string; lots?: number; price?: number }>;
  estimate?: number;
};
type Month = { month: string; trades: number; net: number; estimate?: number };
/** One strategy on one index. */
type Item = TrailSettings & StrategyOptions & {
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
const PERIODS = [{ value: 30, label: '1M' }, { value: 90, label: '3M' }, { value: 182, label: '6M' }, { value: 365, label: '1Y' }];
const STATUS = { QUEUED: 'Waiting', RUNNING: 'Running', DONE: 'Done', FAILED: 'Failed', CANCELLED: 'Cancelled' };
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
  const { underlyings, timeframes } = data.options;
  // India Fusion AI (tradeOnly) is not tested here: it has its own backtest on its screen.
  const strategies = data.options.strategies.filter((s) => !s.tradeOnly);
  const [strategyIds, setStrategyIds] = useState(() => strategies.slice(0, 1).map((s) => s.id));
  const [chosenIndices, setChosenIndices] = useState(() => underlyings.slice(0, 1));
  /** Only what the user chose; the others use the strategy's own timeframe. */
  const [frames, setFrames] = useState<Record<string, number>>({});
  /** Only what the user typed; until then the smallest number the strategies allow. */
  const [typedLots, setLots] = useState<string>();
  /** Only what the user typed; the others use the strategy's suggested buffer. */
  const [buffers, setBuffers] = useState<Record<string, string>>({});
  /** Only what the user chose; 0 = the strategy's own target. */
  const [targets, setTargets] = useState<Record<string, number>>({});
  /** SL in index points for each index; '' = each strategy's own. */
  const [stops, setStops] = useState<Record<string, string>>({});
  const [trail, setTrail] = useState(TRAIL_OFF);
  const [slTrail, setSlTrail] = useState(false);
  const [ichimoku, setIchimoku] = useState(ICHIMOKU_DEFAULT);
  const [fvg, setFvg] = useState(() => fvgFromIndia({}));
  const [rows, setRows] = useState<Backtest[]>([]);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [detail, setDetail] = useState<Backtest | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(() => daysAgo(90));
  const [to, setTo] = useState(() => daysAgo(1));

  const runningId = rows.find((row) => row.active)?._id;
  const tone = (value: number) => (value > 0 ? styles.profit : value < 0 ? styles.loss : null);
  const itemName = (item: Item) =>
    `${strategies.find((s) => s.id === item.strategyId)?.name ?? item.strategyId} · ${item.underlying} ${item.timeframe}m${item.trailDistanceR === undefined ? '' : ' · trail'}${changedOptions(item) ? ` · ${changedOptions(item)}` : ''}`;
  const name = (row: Backtest) => {
    if (row.items.length === 1) return itemName(row.items[0]);
    const count = new Set(row.items.map((item) => item.strategyId)).size;
    return `${count} ${count === 1 ? 'strategy' : 'strategies'} · ${[...new Set(row.items.map((item) => item.underlying))].join(', ')}`;
  };

  const chosen = strategies.filter((s) => strategyIds.includes(s.id));
  const ownFrame = (s: IndiaStrategy) => {
    const live = s.timeframes ?? timeframes;
    return live.includes(15) ? 15 : live[0];
  };
  const frameOf = (s: IndiaStrategy) => frames[s.id] ?? ownFrame(s);
  const bufferOf = (s: IndiaStrategy) => buffers[s.id] ?? String(s.defaultSlBuffer ?? 5);
  const step = chosen.some((s) => s.evenLots) ? 2 : 1;
  /** For the SL notes: the target, when every strategy has the same one. */
  const sameTarget = chosen.every((s) => targets[s.id] === targets[chosen[0].id]) ? targets[chosen[0]?.id] ?? 0 : 0;
  const lots = typedLots ?? '2';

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
    await act(() => indiaFetch('backtests', token, 'POST', {
      strategies: chosen.map((s) => ({ strategyId: s.id, timeframe: frameOf(s), slBufferPoints: Number(bufferOf(s)), ...trailSettings(trail), ...(slTrail && !slTrailBuiltIn(s.id) ? { slTrail: true } : {}), ...(s.configurable ? toOptions(ichimoku) : {}), ...(s.fvgEntries ? fvg : {}), ...(targets[s.id] ? { targetR: targets[s.id] } : {}) })),
      underlyings: chosenIndices, lots: Number(lots), from: from.trim(), to: to.trim(),
      ...(chosenIndices.some((u) => Number(stops[u])) ? { stopPoints: Object.fromEntries(chosenIndices.filter((u) => Number(stops[u])).map((u) => [u, Number(stops[u])])) } : {}),
    }));
  }

  const valid = chosen.length > 0 && chosenIndices.length > 0 && trailValid(trail) && chosenIndices.every((u) => stopValid(stops[u] ?? ''))
    && (!chosen.some((s) => s.configurable) || ichimokuValid(ichimoku))
    && /^[1-9]\d*$/.test(lots.trim()) && Number(lots) % step === 0
    && chosen.every((s) => /^\d+(\.\d+)?$/.test(bufferOf(s).trim()))
    && DAY.test(from.trim()) && DAY.test(to.trim());

  const reason = runningId ? 'A backtest is running' : !unit ? 'Connect a broker first' : !valid ? 'Check the fields' : '';
  const statusTone = (status: Backtest['status']): BadgeTone => (status === 'DONE' ? 'good' : status === 'FAILED' ? 'bad' : 'neutral');

  return (
    <>
      <Text style={styles.intro}>
        Test strategies on past prices with the same rules as live paper trading. You can leave this screen while it runs. Past results do
        not promise future profit.
      </Text>
      {error ? <Text style={styles.loss} accessibilityLiveRegion="polite">{error}</Text> : null}

      <View style={styles.panel}>
        <MultiChips
          label="Strategies" chosen={strategyIds} onChange={setStrategyIds}
          options={strategies.map((s) => ({ value: s.id, label: `${s.name}${s.side === 'BUY' ? ' (CE)' : s.side === 'SELL' ? ' (PE)' : ''}` }))}
        />
        <MultiChips label="Indices" chosen={chosenIndices} onChange={setChosenIndices} options={underlyings.map((u) => ({ value: u, label: u }))} />
        {chosen.map((s) => (
          <View key={s.id}>
            <Chips
              label={`Timeframe · ${s.name}`} value={frameOf(s)}
              onChange={(value) => setFrames((current) => ({ ...current, [s.id]: value }))}
              options={timeframes.map((t) => ({ value: t, label: t === ownFrame(s) ? `${t}m (default)` : `${t}m` }))}
            />
            {s.timeframes && !s.timeframes.includes(frameOf(s)) ? <Text style={styles.muted}>Live: {s.timeframes.join(', ')}m only</Text> : null}
          </View>
        ))}
        {chosen.filter((s) => !s.fixedTarget).map((s) => (
          <TargetField
            key={s.id} label={`Target · ${s.name}`} value={targets[s.id] ?? 0}
            onChange={(value) => setTargets((current) => ({ ...current, [s.id]: value }))}
          />
        ))}
        {chosenIndices.map((u) => (
          <StopField
            key={u} label={`SL · ${u}`} value={stops[u] ?? ''} targetR={sameTarget}
            onChange={(value) => setStops((current) => ({ ...current, [u]: value }))}
          />
        ))}
        {chosenIndices.some((u) => stops[u]) ? <Text style={styles.muted}>Used for every chosen strategy. The SL buffer is not used with it.</Text> : null}
        <Chips
          label="Period (max 1 year)"
          value={to === daysAgo(1) ? PERIODS.find((p) => from === daysAgo(p.value))?.value ?? 0 : 0}
          onChange={(days) => { setFrom(daysAgo(days)); setTo(daysAgo(1)); }}
          options={PERIODS}
        />
        <View style={styles.actions}>
          <Field label="From" value={from} onChange={setFrom} />
          <Field label="To" value={to} onChange={setTo} />
        </View>
        <View style={styles.grid}>
          <Field label={step > 1 ? `Lots (${step}, ${2 * step}, ${3 * step}…)` : 'Lots'} value={lots} onChange={setLots} keyboardType="number-pad" />
          {chosen.map((s) => (
            <Field
              key={s.id} label={`SL buffer · ${s.name}`} value={bufferOf(s)} keyboardType="decimal-pad"
              onChange={(value) => setBuffers((current) => ({ ...current, [s.id]: value }))}
            />
          ))}
        </View>
        {chosen.filter((s) => s.expiryDayOnly?.some((u) => chosenIndices.includes(u))).map((s) => (
          <Text key={s.id} style={styles.muted}>{s.name}: {s.expiryDayOnly!.join(', ')} only on expiry day</Text>
        ))}
        {chosen.filter((s) => s.configurable).map((s) => (
          <View key={s.id} style={styles.field}>
            <Text style={styles.label}>{s.name} settings</Text>
            <IchimokuFields value={ichimoku} onChange={setIchimoku} options />
          </View>
        ))}
        {chosen.filter((s) => s.fvgEntries).map((s) => (
          <View key={s.id} style={styles.field}>
            <Text style={styles.label}>{s.name} entries</Text>
            <FvgFields value={fvg} onChange={setFvg} />
          </View>
        ))}
        <SlTrailField
          value={slTrail} onChange={setSlTrail} minLot="1 lot"
          note="With one target, TP1 is halfway to it; without a target it is 1:1. Opening Range Retest always does this."
        />
        <IndiaTrailFields value={trail} onChange={setTrail} />
        {reason ? <Text style={styles.reason}>{reason}</Text> : null}
        <PrimaryButton label="Run backtest" loading={busy} disabled={busy || Boolean(reason)} onPress={() => void start()} />
      </View>
      {unit === 'POINTS' ? (
        <Text style={styles.intro}>≈ amounts are estimated from calculated option prices. Real old option prices need a broker data plan (optional).</Text>
      ) : null}

      <Text style={styles.label}>Your backtests{rows.length ? ` · ${rows.length}` : ''}</Text>
      {rows.length === 0 ? <Text style={styles.muted}>No backtest yet.</Text> : null}
      {rows.map((row) => {
        const open = detail?._id === row._id;
        const showNet = row.summary && (row.unit === 'RUPEES' || oneIndex(row.items));
        return (
          <View key={row._id} style={[styles.run, open && styles.runOpen]}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle} numberOfLines={1}>{name(row)}</Text>
                <Text style={styles.quiet}>{row.from} → {row.to} · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}</Text>
              </View>
              <View style={styles.result}>
                {showNet ? <Text style={[styles.resultMain, tone(row.summary!.net)]}>{amount(row.summary!.net, row.unit)}</Text> : null}
                {row.summary?.estimate === undefined ? null : (
                  <Text style={[showNet ? styles.quiet : styles.resultMain, tone(row.summary.estimate)]}>≈ {rupees(row.summary.estimate)}</Text>
                )}
              </View>
            </View>
            <View style={styles.row}>
              <View style={styles.inline}>
                <Badge label={row.status === 'RUNNING' ? `Running ${row.progress}%` : STATUS[row.status]} tone={statusTone(row.status)} />
                {row.summary ? <Text style={styles.quiet}>{row.summary.trades} trades · {row.summary.winRate}% win</Text> : null}
              </View>
              <View style={styles.inline}>
                {row.status === 'DONE' ? (
                  <Pressable
                    accessibilityRole="button" disabled={busy} style={styles.smallBtn}
                    onPress={() => (open ? setDetail(null) : void act(async () => setDetail(await indiaFetch<Backtest>(`backtests/${row._id}`, token))))}
                  >
                    <Text style={styles.smallBtnText}>{open ? 'Hide' : 'View'}</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button" accessibilityLabel={row.active ? 'Cancel backtest' : 'Delete backtest'} disabled={busy}
                  style={styles.smallBtn}
                  onPress={() => void act(async () => {
                    await indiaFetch(`backtests/${row._id}`, token, 'DELETE');
                    if (open) setDetail(null);
                  })}
                >
                  <Text style={[styles.smallBtnText, styles.loss]}>{row.active ? 'Cancel' : 'Delete'}</Text>
                </Pressable>
              </View>
            </View>
            {row.status === 'RUNNING' ? <View style={styles.progress}><View style={[styles.progressFill, { width: `${row.progress}%` }]} /></View> : null}
            {row.status === 'FAILED' && row.error ? <Text style={styles.loss}>{row.error}</Text> : null}
            {open && detail?.summary ? (
              <>
                <ReportShare load={(format) => indiaFetch<ReportFile>(`backtests/${detail._id}/export?format=${format}`, token)} />
                <RunReport run={detail} token={token} itemName={itemName} />
              </>
            ) : null}
          </View>
        );
      })}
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
    ...(item.trailDistanceR === undefined ? [] : [['Trailing SL', trailText(item)]] as [string, string][]),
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
            {t.spotTarget === undefined
              ? `SL ${level(t.spotStop, t.stopPremium)} · sold: ${(t.parts ?? []).map((part) => `${part.lots === undefined ? '' : `${part.lots} lot${part.lots === 1 ? '' : 's'} `}${exitLabel(part.reason)} ${part.price === undefined ? part.spot : `₹${part.price}`}`).join(' / ')}`
              : `SL ${level(t.spotStop, t.stopPremium)} · ${t.spotTarget1 === undefined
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
    flex: { flex: 1, gap: 2, minWidth: 0 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    intro: { color: colors.quiet, fontSize: 11, lineHeight: 16 },
    panel: { gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 10 },
    reason: { color: colors.quiet, fontSize: 12, textAlign: 'center' },
    label: { color: colors.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
    quiet: { color: colors.quiet, fontSize: 11 },
    run: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel, overflow: 'hidden' },
    runOpen: { borderColor: colors.accent },
    result: { alignItems: 'flex-end', gap: 1 },
    resultMain: { color: colors.text, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
    smallBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
    smallBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    progress: { height: 3, borderRadius: 2, backgroundColor: colors.line, overflow: 'hidden' },
    progressFill: { height: 3, backgroundColor: colors.accent },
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
    fieldHalf: { flex: 1, minWidth: '45%', gap: 6, justifyContent: 'flex-end' },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minHeight: 34, justifyContent: 'center', paddingHorizontal: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 17,
    },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    chipText: { color: colors.muted, fontSize: 13 },
    chipTextOn: { color: colors.accent, fontWeight: '600' },
  });
}
