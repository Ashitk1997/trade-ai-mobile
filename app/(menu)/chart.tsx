import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { MiniBarChart } from '@/components/MiniBarChart';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { describePlanError } from '@/lib/plan-errors';
import { chartTimeframeForStrategy, defaultTimeframeForStrategy, strategyUsesFixedChartTimeframe } from '@/lib/strategy-timeframes';
import { TIMEFRAME_OPTIONS, timeframeLabel } from '@/lib/timeframes';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { tickKey, useLiveTicks } from '@/hooks/use-live-ticks';


const LIVE_REFRESH_MS = 8_000;

const PUBLIC_ACCOUNT = '';

type BrokerAccount = { id: string; platform?: string; brokerName: string; connectionStatus: string };
type StrategyDefinition = { id: string; name: string; defaults?: Record<string, number> };

type ChartBar = { time?: number; open?: number; high?: number; low?: number; close?: number };

type ChartPayload = {
  symbol?: string;
  timeframe?: number;
  bars?: ChartBar[];
  signalNote?: string;
  account?: { balance?: number; equity?: number };
  message?: string;
  pnl?: { totalTrades?: number; winRate?: number; netPoints?: number };
};

export default function ChartScreen() {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [accountId, setAccountId] = useState(PUBLIC_ACCOUNT);
  const [strategyId, setStrategyId] = useState('GOLD_SCALP');
  const [timeframe, setTimeframe] = useState(5);
  const [payload, setPayload] = useState<ChartPayload | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const loadSeq = useRef(0);

  const connected = useMemo(
    () => accounts.filter((a) => (a.platform ?? 'MT5') === 'MT5' && a.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const liveSymbol = payload?.symbol ?? 'XAUUSD';
  const tickTargets = useMemo(
    () => accountId && connected.some((account) => account.id === accountId)
      ? [{ accountId, symbol: liveSymbol }] : [],
    [accountId, connected, liveSymbol],
  );
  const ticks = useLiveTicks(token, tickTargets);
  const tick = ticks[tickKey(accountId, liveSymbol)];

  useEffect(() => {
    if (!token) return;
    void Promise.all([
      apiFetch<BrokerAccount[]>('/brokers/accounts', { token, skipLoader: true }),
      apiFetch<StrategyDefinition[]>('/strategies/catalog', { token, skipLoader: true }),
    ])
      .then(([acctRows, catRows]) => {
        setAccounts(acctRows);
        if (Array.isArray(catRows) && catRows.length > 0) {
          setCatalog(catRows);
          setStrategyId((prev) => (catRows.some((c) => c.id === prev) ? prev : catRows[0].id));
        }
        const first = acctRows.find((a) => a.connectionStatus === 'CONNECTED');
        setAccountId(first?.id ?? PUBLIC_ACCOUNT);
      })
      .catch(() => undefined);
  }, [token]);

  const selected = catalog.find((c) => c.id === strategyId);
  const numericParams = useMemo(() => {
    const raw = selected?.defaults ?? { movePercent: 0.05 };
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number(v)]));
  }, [selected]);

  const buildBody = useCallback(() => {
    const useAccount = accountId && connected.some((a) => a.id === accountId);
    const payloadTf = chartTimeframeForStrategy(strategyId, timeframe);
    return {
      ...(useAccount ? { accountId } : {}),
      strategyId,
      symbol: 'XAUUSD',
      timeframe: payloadTf,
      params: numericParams,
      maxBars: 120,
    };
  }, [accountId, connected, strategyId, timeframe, numericParams]);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!token) return;
      const seq = ++loadSeq.current;
      if (!opts?.silent) {
        setBusy(true);
        setError('');
      }
      try {
        const data = await apiFetch<ChartPayload>('/strategies/chart-data', {
          token,
          method: 'POST',
          body: JSON.stringify(buildBody()),
          skipLoader: Boolean(opts?.silent),
        });
        if (seq !== loadSeq.current) return;
        setPayload(data);
      } catch (e) {
        if (seq !== loadSeq.current) return;
        if (!opts?.silent) {
          setPayload(null);
          setError(describePlanError(e, 'Chart data failed.'));
        }
      } finally {
        if (seq === loadSeq.current && !opts?.silent) setBusy(false);
      }
    },
    [buildBody, token],
  );

  useEffect(() => {
    if (token) void load();
  }, [accountId, strategyId, timeframe, token, load]);

  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => void load({ silent: true }), LIVE_REFRESH_MS);
    return () => clearInterval(id);
  }, [token, load]);

  const last = payload?.bars?.[payload.bars.length - 1];
  const tfShown = payload?.timeframe ?? chartTimeframeForStrategy(strategyId, timeframe);

  return (
    <Screen scroll>
      <Eyebrow>TRADE NEXUS AI</Eyebrow>
      <Title>Chart snapshot</Title>
      <Hint>Public candles without MT5. Pick a connected account for live broker prices.</Hint>

      <PlanUsageBanner />

      <Card>
        <Text style={styles.label}>Data source</Text>
        <View style={styles.pickerWrap}>
          <Picker selectedValue={accountId} onValueChange={setAccountId}>
            <Picker.Item label="Public candles (no account)" value={PUBLIC_ACCOUNT} />
            {connected.map((a) => (
              <Picker.Item key={a.id} label={`${a.brokerName} (live)`} value={a.id} />
            ))}
          </Picker>
        </View>
        <Text style={styles.label}>Strategy</Text>
        <View style={styles.pickerWrap}>
          <Picker
            selectedValue={strategyId}
            onValueChange={(id) => {
              const next = String(id);
              setStrategyId(next);
              setTimeframe(defaultTimeframeForStrategy(next));
            }}
            enabled={catalog.length > 0}
          >
            {(catalog.length ? catalog : [{ id: 'GOLD_SCALP', name: 'Gold Scalp' }]).map((s) => (
              <Picker.Item key={s.id} label={s.name} value={s.id} />
            ))}
          </Picker>
        </View>
        <Text style={styles.label}>Timeframe</Text>
        <View style={styles.pickerWrap}>
          <Picker
            selectedValue={timeframe}
            onValueChange={(v) => setTimeframe(Number(v))}
            enabled={!strategyUsesFixedChartTimeframe(strategyId)}
          >
            {TIMEFRAME_OPTIONS.map((t) => (
              <Picker.Item key={t.value} label={t.label} value={t.value} />
            ))}
          </Picker>
        </View>
        {strategyUsesFixedChartTimeframe(strategyId) ? (
          <Text style={styles.hintSmall}>
            Chart locked to {timeframeLabel(chartTimeframeForStrategy(strategyId, timeframe))} for this strategy.
          </Text>
        ) : null}
        <PrimaryButton
          label={busy ? 'Loading…' : 'Refresh chart'}
          onPress={() => void load()}
          disabled={busy}
          loading={busy}
        />
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {tick ? (
        <Card>
          <Text style={styles.kpiLabel}>{tick.source === 'stream' ? 'Live' : 'Fallback'} price · {liveSymbol}</Text>
          <Text style={styles.meta}>Bid {tick.bid.toFixed(2)} · Ask {tick.ask.toFixed(2)}</Text>
        </Card>
      ) : null}

      {last && (
        <Card>
          <Text style={styles.kpiLabel}>
            Last close · {payload?.symbol ?? 'XAUUSD'} · {timeframeLabel(tfShown)}
          </Text>
          <Text style={styles.kpiValue}>{last.close?.toFixed(2) ?? '—'}</Text>
          <Text style={styles.meta}>
            H {last.high?.toFixed(2)} · L {last.low?.toFixed(2)}
          </Text>
          {payload?.signalNote ? <Text style={styles.signal}>{payload.signalNote}</Text> : null}
          {payload?.account?.equity != null ? (
            <Text style={styles.meta}>Equity {payload.account.equity.toFixed(2)}</Text>
          ) : null}
          {payload?.pnl?.totalTrades != null ? (
            <Text style={styles.meta}>
              Backtest on chart: {payload.pnl.totalTrades} trades · WR {payload.pnl.winRate?.toFixed(1)}% ·{' '}
              {payload.pnl.netPoints?.toFixed(1)} pts
            </Text>
          ) : null}
        </Card>
      )}

      {payload?.bars && payload.bars.length > 0 && (
        <Card>
          <MiniBarChart bars={payload.bars} height={110} />
        </Card>
      )}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  label: { color: theme.muted, fontSize: 12, marginBottom: 4 },
  hintSmall: { color: theme.quiet, fontSize: 11, marginBottom: 8 },
  pickerWrap: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    marginBottom: 12,
    overflow: 'hidden',
  },
  error: { color: theme.red, marginTop: 8, fontSize: 13 },
  kpiLabel: { color: theme.muted, fontSize: 11 },
  kpiValue: { color: theme.text, fontSize: 28, fontWeight: '700', marginVertical: 4 },
  meta: { color: theme.muted, fontSize: 12 },
  signal: { color: theme.mint, fontSize: 13, marginTop: 8 },
  });
}
