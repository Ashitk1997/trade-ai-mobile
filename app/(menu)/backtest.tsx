import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';
import { chartMinutesToCandlestickTf, isCandlestickCatalogEntry } from '@/lib/candlestick-strategies';
import { priceDifferenceToPips } from '@/lib/pip-calculation';
import { TipLabel } from '@/components/InfoTip';
import { FvgFields } from '@/components/FvgFields';
import { SlTrailField, slTrailBuiltIn } from '@/components/SlTrailField';
import { BACKTEST_TIMEFRAMES, backtestTimeframeForStrategy, hasFixedLiveTimeframe } from '@/lib/strategy-timeframes';
import { GOLD_EMA_ID, GOLD_EMA_STOP_DEFAULT, GOLD_EMA_STOP_ERROR, GOLD_EMA_STOP_KEY, goldEmaStopNote, goldEmaStopValid } from '@/lib/gold-ema-options';
import { FVG_DEFAULT, FVG_ID, fvgToParams } from '@/lib/fvg-options';


type BrokerAccount = { id: string; brokerName: string; connectionStatus: string };

type StrategyDefinition = { id: string; name: string; engine?: string };

type BacktestSummary = {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPoints: number;
};

type Realistic = { trades: number; wins: number; losses: number; winRate: number; profitFactor: number | null; netPoints: number; pnlUsd: number };

/** The part of the backtest report this screen shows. */
type BacktestReport = { realisticNote?: string; dataWarning?: string; summary: { realistic?: Realistic; signals: number; wins: number; losses: number; winRate: number; netPoints: number }; historyNote: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A date in India, `days` before today, as YYYY-MM-DD. */
const daysAgo = (days: number) => new Date(Date.now() + 19_800_000 - days * 86_400_000).toISOString().slice(0, 10);

export default function BacktestScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [accountId, setAccountId] = useState('');
  const [stopLoss, setStopLoss] = useState('10');
  const [lots, setLots] = useState('0.01');
  const [protectionMode, setProtectionMode] = useState<'OFF' | 'AUTO' | 'TELEGRAM'>('OFF');
  const [minRiskPct, setMinRiskPct] = useState('50');
  const [minPeakPoints, setMinPeakPoints] = useState('0');
  const [retracePct, setRetracePct] = useState('50');
  const [bookPct, setBookPct] = useState('50');
  const [fullCloseRetracePct, setFullCloseRetracePct] = useState('40');
  const [reEntryEnabled, setReEntryEnabled] = useState(true);
  const [reEntrySlPoints, setReEntrySlPoints] = useState('5');
  const [maxCycles, setMaxCycles] = useState('0');
  const [resultLots, setResultLots] = useState(0.01);
  const [resultProtection, setResultProtection] = useState<'OFF' | 'AUTO' | 'TELEGRAM'>('OFF');
  const [resultProtectionDetails, setResultProtectionDetails] = useState('');
  const [resultStopLoss, setResultStopLoss] = useState<number | null>(null);
  const [result, setResult] = useState<BacktestSummary | null>(null);
  /** The same trades followed on smaller candles, after the spread. */
  const [realistic, setRealistic] = useState<{ result?: Realistic; note?: string; warning?: string }>({});
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const { strategy: picked } = useLocalSearchParams<{ strategy?: string }>();
  const [strategyId, setStrategyId] = useState('GOLD_SCALP');
  /** Only what the user chose for a strategy; otherwise its own timeframe. */
  const [frames, setFrames] = useState<Record<string, number>>({});
  const [from, setFrom] = useState(() => daysAgo(30));
  const [to, setTo] = useState(() => daysAgo(0));
  const [resultNote, setResultNote] = useState('');
  const [resultName, setResultName] = useState('');
  const [fvg, setFvg] = useState(FVG_DEFAULT);
  const [goldEmaStop, setGoldEmaStop] = useState(GOLD_EMA_STOP_DEFAULT);
  const [slTrail, setSlTrail] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const candlestick = isCandlestickCatalogEntry(catalog.find((row) => row.id === strategyId));
  const ownTimeframe = candlestick ? 15 : backtestTimeframeForStrategy(strategyId);
  const timeframe = frames[strategyId] ?? ownTimeframe;
  const labelOf = (value: number) => BACKTEST_TIMEFRAMES.find((row) => row.value === value)?.label ?? String(value);

  useEffect(() => {
    if (!token) return;
    Promise.all([
      apiFetch<BrokerAccount[]>('/brokers/accounts', { token }),
      apiFetch<StrategyDefinition[]>('/strategies/catalog', { token }),
    ])
      .then(([rows, strategies]) => {
        setAccounts(rows);
        const connected = rows.find((a) => a.connectionStatus === 'CONNECTED') ?? rows[0];
        if (connected) setAccountId(connected.id);
        if (strategies.length > 0) {
          setCatalog(strategies);
          // Opened from Forex Strategies: that strategy.
          setStrategyId(strategies.some((one) => one.id === picked) ? picked! : strategies[0].id);
        }
      })
      .catch(() => undefined);
  }, [token, picked]);

  const run = useCallback(async () => {
    if (!token) return;
    const stopLossNum = Number(stopLoss);
    if (strategyId === GOLD_EMA_ID && !goldEmaStopValid(goldEmaStop)) {
      setError(GOLD_EMA_STOP_ERROR);
      return;
    }
    if (!stopLoss.trim() || !Number.isFinite(stopLossNum) || stopLossNum < 0.1 || stopLossNum > 5000) {
      setError('Stop loss must be between 0.1 and 5000 price points.');
      return;
    }
    const lotsNum = Number(lots);
    if (!lots.trim() || !Number.isFinite(lotsNum) || lotsNum < 0.01 || lotsNum > 100 || Math.abs(lotsNum * 100 - Math.round(lotsNum * 100)) > 1e-8) {
      setError('Lots must be between 0.01 and 100 in 0.01 increments.');
      return;
    }
    if ((!DAY.test(from.trim()) || !DAY.test(to.trim()) || from.trim() > to.trim())) {
      setError('Enter the dates as YYYY-MM-DD, the start first.');
      return;
    }
    const inRange = (value: string, min: number, max: number, integer = false) => {
      const number = Number(value);
      return value.trim() !== '' && Number.isFinite(number) && number >= min && number <= max && (!integer || Number.isInteger(number));
    };
    if (protectionMode !== 'OFF' && (
      !inRange(retracePct, 1, 99, true) ||
      !inRange(bookPct, 1, protectionMode === 'AUTO' ? 99 : 100, true) ||
      (protectionMode === 'AUTO' && !inRange(minRiskPct, 1, 99, true)) ||
      (protectionMode === 'TELEGRAM' && (
        !inRange(minPeakPoints, 0, 5000) || !inRange(fullCloseRetracePct, 0, 99, true) ||
        (Number(fullCloseRetracePct) > 0 && Number(fullCloseRetracePct) <= Number(retracePct)) ||
        (reEntryEnabled && (!inRange(reEntrySlPoints, 0.01, 5000) || !inRange(maxCycles, 0, 100, true)))
      ))
    )) {
      setError('Check protection values. Full close retrace must exceed first retrace or be 0.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    setRealistic({});
    try {
      setResultName(`${catalog.find((row) => row.id === strategyId)?.name ?? strategyId} · ${labelOf(timeframe)}`);
      setResultNote('');
      if (candlestick) {
        const cs = await apiFetch<{ dataSource?: string; realistic?: Realistic; realisticNote?: string; dataWarning?: string; report: BacktestSummary & { netProfit: number; winRate: number } }>(
          `/candlestick-strategies/${strategyId}/backtest`,
          {
            token,
            method: 'POST',
            body: JSON.stringify({ ...(accountId ? { accountId } : {}), symbol: 'XAUUSD', fromDate: from.trim(), toDate: to.trim(), timeframe: chartMinutesToCandlestickTf(timeframe), lots: lotsNum, ...(slTrail ? { slTrail: true } : {}) }),
          },
        );
        setResult({
          totalTrades: cs.report.totalTrades,
          wins: cs.report.wins,
          losses: cs.report.losses,
          winRate: cs.report.winRate * 100,
          netPoints: cs.report.netProfit,
        });
        setRealistic({ result: cs.realistic, note: cs.realisticNote, warning: cs.dataWarning });
        if (cs.dataSource && cs.dataSource !== 'MT5') setResultNote(`Candle source: ${cs.dataSource}. Connect MT5 for your broker's candles.`);
        setResultStopLoss(null);
        return;
      }
      const params = {
        ...(strategyId === FVG_ID ? fvgToParams(fvg) : {}),
        ...(strategyId === GOLD_EMA_ID ? { [GOLD_EMA_STOP_KEY]: Number(goldEmaStop) } : {}),
        ...(slTrail && !slTrailBuiltIn(strategyId) ? { slTrail: 1 } : {}),
      };
      const payload = await apiFetch<BacktestReport>('/strategies/backtest-report', {
        token,
        method: 'POST',
        body: JSON.stringify({
          ...(accountId ? { accountId } : {}),
          strategyId,
          symbol: 'XAUUSD',
          timeframe,
          fromDate: from.trim(),
          toDate: to.trim(),
          exitMode: 'ALL',
          ...(strategyId === 'SMC_GOLD_CHALLENGE' || strategyId === GOLD_EMA_ID ? {} : { maxStopLossPoints: stopLossNum }),
          ...(Object.keys(params).length ? { params } : {}),
          lots: lotsNum,
          ...(protectionMode === 'OFF' ? {} : {
            profitProtection: {
              mode: protectionMode,
              minRiskPct: protectionMode === 'AUTO' ? Number(minRiskPct) : 50,
              minPeakPoints: protectionMode === 'TELEGRAM' ? Number(minPeakPoints) : 0,
              retracePct: Number(retracePct),
              bookPct: Number(bookPct),
              fullCloseRetracePct: protectionMode === 'TELEGRAM' ? Number(fullCloseRetracePct) : 0,
              reEntryEnabled: protectionMode === 'TELEGRAM' && reEntryEnabled,
              reEntrySlPoints: protectionMode === 'TELEGRAM' && reEntryEnabled ? Number(reEntrySlPoints) : 5,
              reEntryUseLastBookVolume: true,
              maxCycles: protectionMode === 'TELEGRAM' && reEntryEnabled ? Number(maxCycles) : 0,
            },
          }),
        }),
      });
      const { signals, realistic: real, ...summary } = payload.summary;
      setRealistic({ result: real, note: payload.realisticNote, warning: payload.dataWarning });
      setResult({ ...summary, totalTrades: signals });
      setResultNote(payload.historyNote);
      setResultStopLoss(strategyId === GOLD_EMA_ID ? null : stopLossNum);
      setResultLots(lotsNum);
      setResultProtection(protectionMode);
      setResultProtectionDetails(protectionMode === 'OFF' ? '' :
        `${protectionMode === 'AUTO' ? `Min peak ${minRiskPct}% risk` : `Min peak ${minPeakPoints} points`} · Retrace ${retracePct}% · Close ${bookPct}%${protectionMode === 'TELEGRAM' ? ` · Full close ${fullCloseRetracePct}% · Re-entry ${reEntryEnabled ? `on, SL ${reEntrySlPoints}, cycles ${maxCycles === '0' ? 'unlimited' : maxCycles}` : 'off'}` : ''}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Backtest failed.');
    } finally {
      setBusy(false);
    }
  }, [accountId, stopLoss, token, lots, protectionMode, minRiskPct, minPeakPoints, retracePct, bookPct, fullCloseRetracePct, reEntryEnabled, reEntrySlPoints, maxCycles, catalog, strategyId, candlestick, timeframe, from, to, fvg, goldEmaStop, slTrail]);

  return (
    <Screen scroll>
      <Eyebrow>TRADE NEXUS AI</Eyebrow>
      <Title>Quick backtest</Title>
      <Hint>Pick any strategy from the catalog · candlestick patterns use the pattern engine backtest.</Hint>

      <Card>
        <Text style={styles.label}>Strategy</Text>
        <View style={styles.pickerWrap}>
          <Picker
            selectedValue={strategyId}
            onValueChange={(v) => setStrategyId(String(v))}
            dropdownIconColor={colors.mint}
            style={styles.picker}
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
            onValueChange={(value) => setFrames((current) => ({ ...current, [strategyId]: Number(value) }))}
            dropdownIconColor={colors.mint}
            style={styles.picker}
          >
            {BACKTEST_TIMEFRAMES.map((row) => (
              <Picker.Item key={row.value} label={row.value === ownTimeframe ? `${row.label} (default)` : row.label} value={row.value} />
            ))}
          </Picker>
        </View>
        {!candlestick && timeframe !== ownTimeframe && hasFixedLiveTimeframe(strategyId) ? (
          <Text style={styles.label}>Live alerts and auto trade run this strategy on {labelOf(ownTimeframe)} only. This timeframe is for the backtest.</Text>
        ) : null}
        {!candlestick && timeframe === 1 ? (
          <Text style={styles.label}>M1: only about the last 14 trading days of the chosen dates are tested, and it can take up to a minute.</Text>
        ) : null}
        <Text style={styles.label}>From (YYYY-MM-DD)</Text>
        <TextInput value={from} onChangeText={setFrom} autoCorrect={false} style={styles.input} />
        <Text style={styles.label}>To (YYYY-MM-DD)</Text>
        <TextInput value={to} onChangeText={setTo} autoCorrect={false} style={styles.input} />
        <Text style={styles.label}>Broker account</Text>
        {accounts.some((a) => a.connectionStatus === 'CONNECTED') ? null : (
          <Text style={styles.label}>No MT5 account is connected: the backtest uses free data (Yahoo). Gold is then the futures price.</Text>
        )}
        <View style={styles.pickerWrap}>
          <Picker
            selectedValue={accountId}
            onValueChange={(v) => setAccountId(String(v))}
            dropdownIconColor={colors.mint}
            style={styles.picker}
          >
            {accounts.length === 0 ? <Picker.Item label="Free data (no MT5 account)" value="" /> : null}
            {accounts.map((a) => (
              <Picker.Item key={a.id} label={`${a.brokerName} (${a.connectionStatus})`} value={a.id} />
            ))}
          </Picker>
        </View>
        {strategyId === GOLD_EMA_ID ? (
          <>
            <Text style={styles.label}>SL (points, 5 to 500)</Text>
            <TextInput
              value={goldEmaStop} onChangeText={setGoldEmaStop} keyboardType="decimal-pad"
              accessibilityLabel="Stop loss in price points" style={styles.input}
            />
            <Text style={styles.label}>{goldEmaStopNote(goldEmaStop)}</Text>
          </>
        ) : (
          <>
            <Text style={styles.label}>Max stop loss (price points)</Text>
            <TextInput
              value={stopLoss}
              onChangeText={setStopLoss}
              keyboardType="decimal-pad"
              accessibilityLabel="Maximum stop loss in price points"
              style={styles.input}
            />
            <Text style={styles.label}>XAUUSD: 10 points = $10.00 price distance. Structural SL may be smaller. Backtest only; set auto-trade separately. Past results do not guarantee profit.</Text>
          </>
        )}
        <Text style={styles.label}>Pips: XAUUSD 0.1 · JPY 0.01 · other 0.0001 per pip. USD P/L unchanged.</Text>
        <Text style={styles.label}>Lots</Text>
        <TextInput value={lots} onChangeText={setLots} keyboardType="decimal-pad" style={styles.input} />
        {strategyId === FVG_ID ? <FvgFields value={fvg} onChange={setFvg} /> : null}
        <SlTrailField
          value={slTrail} onChange={setSlTrail} minLot="0.01 lot" builtIn={slTrailBuiltIn(strategyId)}
          note="With one target, TP1 is halfway to it; without a target it is 1:1. Profit protection is not used with it."
        />
        <TipLabel k="ppMain" style={styles.label}>Profit protection</TipLabel>
        <View style={styles.pickerWrap}>
          <Picker selectedValue={protectionMode} onValueChange={(value) => {
            const mode = value as 'OFF' | 'AUTO' | 'TELEGRAM';
            setProtectionMode(mode);
            setRetracePct(mode === 'TELEGRAM' ? '20' : '50');
            setBookPct(mode === 'TELEGRAM' ? '100' : '50');
          }} dropdownIconColor={colors.mint} style={styles.picker}>
            <Picker.Item label="Off (existing backtest)" value="OFF" />
            <Picker.Item label="Auto Trade protection" value="AUTO" />
            <Picker.Item label="Telegram protection on strategy trades" value="TELEGRAM" />
          </Picker>
        </View>
        {protectionMode !== 'OFF' ? (
          <>
            <TipLabel k="ppMinPeak" style={styles.label}>{protectionMode === 'AUTO' ? 'Minimum peak (% of initial SL risk)' : 'Minimum peak (price points)'}</TipLabel>
            <TextInput value={protectionMode === 'AUTO' ? minRiskPct : minPeakPoints} onChangeText={protectionMode === 'AUTO' ? setMinRiskPct : setMinPeakPoints} keyboardType="decimal-pad" style={styles.input} />
            <TipLabel k="ppBookRetrace" style={styles.label}>First retrace %</TipLabel>
            <TextInput value={retracePct} onChangeText={setRetracePct} keyboardType="number-pad" style={styles.input} />
            <TipLabel k="ppBookVolume" style={styles.label}>Close lots %</TipLabel>
            <TextInput value={bookPct} onChangeText={setBookPct} keyboardType="number-pad" style={styles.input} />
            {protectionMode === 'TELEGRAM' ? (
              <>
                <TipLabel k="ppFullRetrace" style={styles.label}>Full close retrace % (0 = off)</TipLabel>
                <TextInput value={fullCloseRetracePct} onChangeText={setFullCloseRetracePct} keyboardType="number-pad" style={styles.input} />
                <TipLabel k="ppReentry" style={styles.label}>Re-entry</TipLabel>
                <Switch value={reEntryEnabled} onValueChange={setReEntryEnabled} />
                {reEntryEnabled ? (
                  <>
                    <TipLabel k="ppReentrySl" style={styles.label}>Re-entry SL (price points)</TipLabel>
                    <TextInput value={reEntrySlPoints} onChangeText={setReEntrySlPoints} keyboardType="decimal-pad" style={styles.input} />
                    <TipLabel k="ppMaxCycles" style={styles.label}>Max re-entry cycles (0 = unlimited)</TipLabel>
                    <TextInput value={maxCycles} onChangeText={setMaxCycles} keyboardType="number-pad" style={styles.input} />
                  </>
                ) : null}
              </>
            ) : null}
            <Text style={styles.label}>XAUUSD P/L assumes 100 oz per lot. Strategy trades only; adverse wick first, TP3 and SL. Partial lots use the live 1–99% and 0.01-lot rounding rule, even for 100%; too-small partials close fully. Telegram re-entry uses last booked lots before TP3 or original SL. Auto Trade re-entry and opposite-signal exits are not simulated. Open trades and their partial closes are excluded. This is not live execution.</Text>
          </>
        ) : null}
        <PrimaryButton label={busy ? 'Running…' : 'Run backtest'} onPress={() => void run()} disabled={busy} loading={busy} />
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {result && (
        <Card>
          <Text style={styles.stat}>{resultName}</Text>
          {resultStopLoss === null ? null : <Text style={styles.stat}>Max SL tested: {resultStopLoss} price points</Text>}
          <Text style={styles.stat}>Protection: {resultProtection === 'OFF' ? 'Off' : resultProtection}</Text>
          {resultProtectionDetails ? <Text style={styles.stat}>{resultProtectionDetails}</Text> : null}
          {realistic.warning ? <Text style={styles.error}>{realistic.warning}</Text> : null}
          {realistic.result ? (
            <>
              <Text style={styles.heading}>Realistic result</Text>
              <Text style={styles.stat}>P/L: {realistic.result.pnlUsd < 0 ? '−' : ''}${Math.abs(realistic.result.pnlUsd).toFixed(2)} · Net points: {realistic.result.netPoints.toFixed(1)}</Text>
              <Text style={styles.stat}>Win rate: {realistic.result.winRate.toFixed(1)}% · Wins / losses: {realistic.result.wins} / {realistic.result.losses}</Text>
              <Text style={styles.stat}>Profit factor: {realistic.result.profitFactor === null ? '—' : realistic.result.profitFactor.toFixed(2)}</Text>
              {realistic.note ? <Text style={styles.label}>{realistic.note}</Text> : null}
              <Text style={styles.heading}>Original backtest</Text>
            </>
          ) : null}
          <Text style={styles.stat}>Trades: {result.totalTrades}</Text>
          <Text style={styles.stat}>Wins / losses: {result.wins} / {result.losses}</Text>
          <Text style={styles.stat}>Win rate: {result.winRate.toFixed(1)}%</Text>
          <Text style={styles.stat}>Net points: {result.netPoints.toFixed(1)}</Text>
          {resultNote ? <Text style={styles.label}>{resultNote}</Text> : null}
          <Text style={styles.stat}>Net pips: {priceDifferenceToPips('XAUUSD', result.netPoints).toFixed(1)}</Text>
          {resultProtection !== 'OFF' ? (
            <Text style={styles.stat}>Estimated closed P/L: ${(result.netPoints * resultLots * 100).toFixed(2)} (no spread, commission or slippage)</Text>
          ) : null}
        </Card>
      )}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  label: { color: theme.muted, fontSize: 12, marginBottom: 6 },
  pickerWrap: { borderWidth: 1, borderColor: theme.line, borderRadius: 8, marginBottom: 12 },
  picker: { color: theme.text },
  input: { borderWidth: 1, borderColor: theme.line, borderRadius: 8, color: theme.text, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  stat: { color: theme.text, fontSize: 13, marginBottom: 6 },
  heading: { color: theme.text, fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  error: { color: theme.red, marginTop: 10 },
  });
}
