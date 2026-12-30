import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { alpha, Badge, EmptyBox, SectionTitle } from '@/components/IndiaUi';
import { ReportShare } from '@/components/ReportShare';
import { SlTrailField } from '@/components/SlTrailField';
import { Card, Hint, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { ReportFile } from '@/lib/india-auto-trade';
import {
  ALERT_UNTIL_CHOICES, fusionDayTime, fusionFetch, FUSION_INDICES, type AlertUntil, type FusionBacktest, type FusionBacktestGroup,
} from '@/lib/india-fusion';

const REFRESH_MS = 3_000;
const SHOWN = 30;
/** A date in India, `days` before today, as YYYY-MM-DD. */
const daysAgo = (days: number) => new Date(Date.now() + 19_800_000 - days * 86_400_000).toISOString().slice(0, 10);
const PERIODS = [{ label: '1 month', days: 30 }, { label: '3 months', days: 91 }, { label: '6 months', days: 183 }, { label: '1 year', days: 365 }];
const money = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`);
const signedR = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}R`;
const rs = (value: number) => `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`;
const EXIT: Record<string, string> = { TARGET: 'TP2', STOP_LOSS: 'Stop loss', BREAKEVEN: 'SL at entry', SQUARE_OFF: '3:15 close', REVERSED: 'Reversed' };
const text = (error: unknown) => (error instanceof Error ? error.message : 'Request failed.');

/** India Fusion AI backtest: the live rules on past candles, with PDF, image and CSV reports to share. */
export function IndiaFusionBacktest({ token, alertUntil }: { token: string; alertUntil: AlertUntil }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [rows, setRows] = useState<FusionBacktest[]>([]);
  const [detail, setDetail] = useState<FusionBacktest | null>(null);
  const [days, setDays] = useState(183);
  const [indices, setIndices] = useState<string[]>(['NIFTY', 'SENSEX']);
  const [until, setUntil] = useState<AlertUntil>(alertUntil);
  const [slTrail, setSlTrail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = rows.find((row) => row.active);

  const load = useCallback(async () => {
    try {
      setRows(await fusionFetch<FusionBacktest[]>('backtests', token));
    } catch (problem) {
      setError(text(problem));
    }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  const runningId = running?._id;
  useEffect(() => {
    if (!runningId) return undefined;
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [runningId, load]);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await work();
      await load();
    } catch (problem) {
      setError(text(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle title="Backtest" count={rows.length || undefined} />
      <Text style={styles.muted}>The live rules on past candles · technical part only · calculated option prices.</Text>
      <Text style={styles.label}>Period (to yesterday)</Text>
      <View style={styles.seg}>
        {PERIODS.map((period) => (
          <Pressable key={period.days} style={[styles.segItem, days === period.days && styles.segOn]} onPress={() => setDays(period.days)}>
            <Text style={[styles.segText, days === period.days && styles.segTextOn]}>{period.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Indices</Text>
      <View style={styles.seg}>
        {FUSION_INDICES.map((index) => {
          const on = indices.includes(index);
          return (
            <Pressable key={index} style={[styles.segItem, on && styles.segOn]} onPress={() => setIndices(on ? indices.filter((row) => row !== index) : [...indices, index])}>
              <Text style={[styles.segText, on && styles.segTextOn]}>{on ? '✓ ' : ''}{index}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.label}>Alerts until</Text>
      <View style={styles.seg}>
        {ALERT_UNTIL_CHOICES.map((choice) => (
          <Pressable key={choice.value} style={[styles.segItem, until === choice.value && styles.segOn]} onPress={() => setUntil(choice.value)}>
            <Text style={[styles.segText, until === choice.value && styles.segTextOn]}>{choice.label}</Text>
          </Pressable>
        ))}
      </View>
      <SlTrailField value={slTrail} onChange={setSlTrail} minLot="1 lot" note="This backtest trades 1 lot, so nothing is sold at TP1." />
      <PrimaryButton
        label={running ? 'A backtest is running' : '▶ Run backtest'} loading={busy} disabled={busy || Boolean(running) || indices.length === 0}
        onPress={() => void act(() => fusionFetch('backtests', token, 'POST', { from: daysAgo(days), to: daysAgo(1), underlyings: indices, alertUntil: until, ...(slTrail ? { slTrail: true } : {}) }))}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {rows.length === 0 ? <EmptyBox>No backtest yet. You can leave the screen while it runs.</EmptyBox> : rows.map((row) => {
        const open = detail?._id === row._id;
        const s = row.summary;
        const status = row.status === 'RUNNING' ? `Running ${row.progress}%` : { QUEUED: 'Waiting', DONE: 'Done', FAILED: 'Failed', CANCELLED: 'Cancelled' }[row.status];
        return (
          <View key={row._id} style={[styles.run, open && { borderColor: alpha(colors.accent, 0.6) }]}>
            <View style={styles.runTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.runName}>{row.underlyings.join(' + ')} · to {row.alertUntil}{row.slTrail ? ' · SL trail' : ''}</Text>
                <Text style={styles.muted}>{row.from} → {row.to}</Text>
              </View>
              <Badge label={status} tone={row.status === 'DONE' ? 'good' : row.status === 'FAILED' ? 'bad' : 'neutral'} />
            </View>
            {row.status === 'RUNNING' ? (
              <View style={styles.progress}><View style={[styles.progressFill, { width: `${row.progress}%` }]} /></View>
            ) : null}
            {s ? (
              <View style={styles.nums}>
                <Num label="Trades" value={String(s.trades)} />
                <Num label="Win rate" value={`${s.winRate}%`} />
                <Num label="Avg" value={signedR(s.avgR)} tone={s.avgR} />
                <Num label="≈ Net" value={money(s.netPnl)} tone={s.netPnl} />
              </View>
            ) : null}
            {row.status === 'FAILED' && row.error ? <Text style={styles.error}>{row.error}</Text> : null}
            <View style={styles.buttons}>
              {row.status === 'DONE' ? (
                <PrimaryButton fill variant="ghost" label={open ? 'Hide' : 'View'} disabled={busy}
                  onPress={() => (open ? setDetail(null) : void act(async () => setDetail(await fusionFetch<FusionBacktest>(`backtests/${row._id}`, token))))} />
              ) : null}
              <PrimaryButton fill variant="ghost" label={row.active ? 'Cancel' : 'Delete'} disabled={busy}
                onPress={() => void act(async () => { await fusionFetch(`backtests/${row._id}`, token, 'DELETE'); if (open) setDetail(null); })} />
            </View>
            {open && detail?.summary ? <Result run={detail} token={token} /> : null}
          </View>
        );
      })}
    </Card>
  );
}

function Num({ label, value, tone }: { label: string; value: string; tone?: number }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <View style={styles.num}>
      <Text style={styles.numLabel}>{label}</Text>
      <Text style={[styles.numValue, tone ? { color: tone > 0 ? colors.accent : colors.danger } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function Result({ run, token }: { run: FusionBacktest; token: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [shown, setShown] = useState(SHOWN);
  const s = run.summary!;
  const trades = run.trades ?? [];
  return (
    <View style={styles.result}>
      <ReportShare title="India Fusion AI backtest" load={(format) => fusionFetch<ReportFile>(`backtests/${run._id}/export?format=${format}`, token)} />
      <View style={styles.nums}>
        <Num label="Profit factor" value={s.profitFactor === null ? '—' : String(s.profitFactor)} tone={s.profitFactor === null ? 0 : s.profitFactor - 1} />
        <Num label="Drawdown" value={money(-s.maxDrawdown)} tone={s.maxDrawdown ? -1 : 0} />
        <Num label="TP2 · SL" value={`${s.targets} · ${s.stops}`} />
      </View>
      <Groups title="By index" rows={run.byIndex ?? []} />
      <Groups title="By alert hour" rows={run.byHour ?? []} />
      {run.months?.length ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>BY MONTH</Text>
          {run.months.map((row) => (
            <View key={row.month} style={styles.line}>
              <Text style={styles.lineText}>{row.month} · {row.trades} trades</Text>
              <Text style={[styles.lineValue, { color: row.netPnl >= 0 ? colors.accent : colors.danger }]}>{money(row.netPnl)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text style={styles.groupTitle}>TRADES · {trades.length}</Text>
      {trades.slice(0, shown).map((trade) => (
        <View key={`${trade.underlying}-${trade.entryAt}`} style={[styles.trade, { borderLeftColor: trade.netPnl >= 0 ? colors.accent : colors.danger }]}>
          <View style={styles.line}>
            <Text style={styles.runName}>{trade.underlying} {trade.strike} {trade.optionType}</Text>
            <Text style={[styles.lineValue, { color: trade.netPnl >= 0 ? colors.accent : colors.danger }]}>≈ {money(trade.netPnl)}</Text>
          </View>
          <Text style={styles.muted}>
            {fusionDayTime(trade.entryAt)} · ≈ {rs(trade.premiumEntry)} → {rs(trade.premiumExit)} · {EXIT[trade.exitReason]}{trade.target1At !== undefined && trade.exitReason !== 'TARGET' ? ' after TP1' : ''} · {signedR(trade.r)}
          </Text>
        </View>
      ))}
      {trades.length > shown ? <PrimaryButton variant="ghost" label={`Show more (${trades.length - shown} left)`} onPress={() => setShown(shown + SHOWN)} /> : null}
      <Hint>Only the technical part (60% of the live score) can be tested; option prices are calculated (≈). The PDF and CSV have every trade.</Hint>
    </View>
  );
}

function Groups({ title, rows }: { title: string; rows: FusionBacktestGroup[] }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  if (!rows.length) return null;
  const best = Math.max(1, ...rows.map((row) => Math.abs(row.stats.netPnl)));
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title.toUpperCase()}</Text>
      {rows.map(({ name, stats }) => (
        <View key={name} style={{ gap: 3 }}>
          <View style={styles.line}>
            <Text style={styles.lineText}>{name}</Text>
            <Text style={[styles.lineValue, { color: stats.netPnl >= 0 ? colors.accent : colors.danger }]}>{money(stats.netPnl)}</Text>
          </View>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${(Math.abs(stats.netPnl) / best) * 100}%`, backgroundColor: stats.netPnl >= 0 ? colors.accent : colors.danger }]} />
          </View>
          <Text style={styles.muted}>{stats.trades} trades · {stats.winRate}% won · avg {signedR(stats.avgR)}</Text>
        </View>
      ))}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  muted: { color: c.quiet, fontSize: 11 },
  label: { color: c.text, fontSize: 13, fontWeight: '700', marginBottom: -4 },
  error: { color: c.danger, fontSize: 12 },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: alpha(c.muted, 0.06), gap: 3 },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segOn: { backgroundColor: c.accentDim, borderWidth: 1, borderColor: alpha(c.accent, 0.6) },
  segText: { color: c.muted, fontSize: 11, fontWeight: '800' },
  segTextOn: { color: c.accent },
  run: { gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: alpha(c.bg, 0.45) },
  runTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  runName: { color: c.text, fontSize: 13, fontWeight: '800' },
  progress: { height: 5, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: c.accent },
  nums: { flexDirection: 'row', gap: 6 },
  num: { flex: 1, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: c.line },
  numLabel: { color: c.quiet, fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  numValue: { color: c.text, fontSize: 14, fontWeight: '900', marginTop: 2 },
  buttons: { flexDirection: 'row', gap: 8 },
  result: { gap: 12 },
  group: { gap: 8, padding: 11, borderRadius: 12, backgroundColor: alpha(c.muted, 0.06) },
  groupTitle: { color: c.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  lineText: { color: c.text, fontSize: 12, fontWeight: '600', flex: 1 },
  lineValue: { fontSize: 12, fontWeight: '800' },
  bar: { height: 5, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 99 },
  trade: { paddingVertical: 7, paddingLeft: 10, borderLeftWidth: 3, gap: 3 },
});
