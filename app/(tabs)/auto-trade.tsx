import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { BrokerTradeHistory } from '@/components/BrokerTradeHistory';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { MarketSwitch } from '@/components/MarketSwitch';
import IndiaAutoTradeScreen from '@/app/(menu)/india-auto-trade';
import { useMarket } from '@/lib/market-choice';
import { useAuth } from '@/context/AuthContext';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { apiFetch } from '@/lib/api';
import { describePlanError } from '@/lib/plan-errors';
import { defaultTimeframeForStrategy } from '@/lib/strategy-timeframes';
import { TIMEFRAME_OPTIONS, timeframeLabel } from '@/lib/timeframes';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useFusionLots } from '@/hooks/useFusionLots';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';
import { deployUsesPyramidAndTrail } from '@/lib/auto-trade-deploy-fields';
import { FvgFields } from '@/components/FvgFields';
import { SlTrailField, slTrailBuiltIn } from '@/components/SlTrailField';
import {
  SHARED_EXIT_OPTIONS, sharedExitMode, type SharedExitMode, usesSharedExit,
} from '@/lib/shared-exit-options';
import { GOLD_EMA_ID, GOLD_EMA_STOP_DEFAULT, GOLD_EMA_STOP_ERROR, GOLD_EMA_STOP_KEY, goldEmaStopNote, goldEmaStopValid } from '@/lib/gold-ema-options';
import { FVG_DEFAULT, FVG_ID, fvgFromParams, fvgToParams } from '@/lib/fvg-options';
import { IchimokuFields, ichimokuValid } from '@/components/IchimokuFields';
import { fromParams, ICHIMOKU_DEFAULT, ICHIMOKU_ID, toParams } from '@/lib/ichimoku-options';
import { LossGuardFields } from '@/components/LossGuardFields';
import { TipLabel } from '@/components/InfoTip';
import {
  EMPTY_LOSS_GUARD_FORM,
  lossGuardFromForm,
  lossGuardToForm,
  type LossGuardForm,
} from '@/lib/profit-protect-types';
import {
  buildCandlestickConfigUpsertBody,
  chartMinutesToCandlestickTf,
  isCandlestickCatalogEntry,
} from '@/lib/candlestick-strategies';


type StrategyId = string;

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};
type StrategyDefinition = { id: StrategyId; name: string; engine?: string; defaults?: Record<string, number> };
type AutoTradeSession = {
  id?: string;
  accountId: string;
  enabled: boolean;
  symbol: string;
  volume: number;
  strategyId: StrategyId;
  strategyParams?: Record<string, number>;
  timeframe?: number;
  stopLossPoints?: number;
  exitMode?: SharedExitMode;
  telegramAlertsEnabled?: boolean;
  enableTargetTrailing?: boolean;
  trailPeakLockPct?: number;
  trailStepTriggerPoints?: number;
  trailStepSlPoints?: number;
  trailMinProfitLockPoints?: number;
  trailMinProfitLockPeakPoints?: number;
  enablePyramidLayers?: boolean;
  pyramidMaxLayers?: number;
  pyramidStepPoints?: number;
  enableProfitProtect?: boolean;
  profitProtectMinPoints?: number;
  profitProtectRetracePct?: number;
  profitProtectBookPct?: number;
  lossGuardEnabled?: boolean;
  lossGuardBufferPips?: number;
  lossGuardBufferMode?: 'pips' | 'usd';
  lossGuardBufferUsd?: number;
  lossGuardReEntryDelaySec?: number;
  lossGuardAiReentry?: boolean;
  lossGuardAiSlPoints?: number;
  lossGuardAiMinScore?: number;
  enableCapitalGrowthMode?: boolean;
  lastError?: string;
  lastSignal?: string;
};

type EngineRunMode = 'off' | 'trade' | 'telegram' | 'both';

const DEFAULT_SYMBOL = 'XAUUSD';
const DEFAULT_VOLUME = 0.01;
const DEFAULT_TF = 5;
const DEFAULT_STRATEGY: StrategyId = 'GOLD_SCALP';

/** Telegram alerts moved to Forex Strategies: auto trade only trades on MT5. */
function runModeFromSession(row: AutoTradeSession | null | undefined): EngineRunMode {
  if (!row) return 'trade';
  return row.enabled ? 'trade' : 'off';
}

function flagsFromRunMode(mode: EngineRunMode) {
  return {
    enabled: mode !== 'off',
    telegramAlertsEnabled: false,
  };
}

function sessionRunning(row: AutoTradeSession | undefined): boolean {
  if (!row) return false;
  return Boolean(row.enabled) || Boolean(row.telegramAlertsEnabled);
}

function strategyName(catalog: StrategyDefinition[], id: string): string {
  return catalog.find((s) => s.id === id)?.name ?? id.replaceAll('_', ' ');
}

/** Forex or India auto trade, by the Forex | India switch. */
export default function AutoTradeTab() {
  const market = useMarket();
  return market === 'india' ? <IndiaAutoTradeScreen header={<MarketSwitch />} /> : <AutoTradeScreen />;
}

function AutoTradeScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const { token } = useAuth();
  const fusionLots = useFusionLots(token);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [sessions, setSessions] = useState<AutoTradeSession[]>([]);
  const [editAccountId, setEditAccountId] = useState('');
  const [strategyId, setStrategyId] = useState<StrategyId>(DEFAULT_STRATEGY);
  const [timeframe, setTimeframe] = useState(DEFAULT_TF);
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  /** As typed, so that decimals can be entered. */
  const [volumeText, setVolumeText] = useState(String(DEFAULT_VOLUME));
  const volume = Number(volumeText) || 0;
  const [ichimoku, setIchimoku] = useState(ICHIMOKU_DEFAULT);
  const [fvg, setFvg] = useState(FVG_DEFAULT);
  const [goldEmaStop, setGoldEmaStop] = useState(GOLD_EMA_STOP_DEFAULT);
  const [exitMode, setExitMode] = useState<SharedExitMode>('TP1');
  const [slTrail, setSlTrail] = useState(false);
  const [maxStop, setMaxStop] = useState('10');
  const [runMode, setRunMode] = useState<EngineRunMode>('trade');
  const [enableTargetTrailing, setEnableTargetTrailing] = useState(true);
  const [enablePyramidLayers, setEnablePyramidLayers] = useState(false);
  const [pyramidMaxLayers, setPyramidMaxLayers] = useState('10');
  const [pyramidStepPoints, setPyramidStepPoints] = useState('3');
  const [trailPeakLockPct, setTrailPeakLockPct] = useState('70');
  const [trailMinProfitLockPoints, setTrailMinProfitLockPoints] = useState('0');
  const [enableProfitProtect, setEnableProfitProtect] = useState(false);
  const [profitProtectMinPoints, setProfitProtectMinPoints] = useState('10');
  const [profitProtectRetracePct, setProfitProtectRetracePct] = useState('50');
  const [profitProtectBookPct, setProfitProtectBookPct] = useState('50');
  const [lossGuardForm, setLossGuardForm] = useState<LossGuardForm>({ ...EMPTY_LOSS_GUARD_FORM });
  const [enableCapitalGrowthMode, setEnableCapitalGrowthMode] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const connected = useMemo(
    () => accounts.filter((a) => a.connectionStatus === 'CONNECTED'),
    [accounts],
  );

  const runningCount = useMemo(
    () => connected.filter((a) => sessionRunning(sessions.find((s) => s.accountId === a.id))).length,
    [connected, sessions],
  );

  const sessionFor = useCallback(
    (accountId: string) => sessions.find((s) => s.accountId === accountId),
    [sessions],
  );

  const syncFormToAccount = useCallback(
    (accountId: string, rows: AutoTradeSession[]) => {
      const row = rows.find((s) => s.accountId === accountId);
      if (row) {
        setStrategyId(row.strategyId);
        setTimeframe(row.timeframe ?? DEFAULT_TF);
        setSymbol(row.symbol);
        setVolumeText(String(row.volume));
        setIchimoku(row.strategyId === ICHIMOKU_ID ? fromParams(row.strategyParams ?? {}) : ICHIMOKU_DEFAULT);
        setFvg(row.strategyId === FVG_ID ? fvgFromParams(row.strategyParams ?? {}) : FVG_DEFAULT);
        setGoldEmaStop(String((row.strategyId === GOLD_EMA_ID ? row.strategyParams?.[GOLD_EMA_STOP_KEY] : undefined) ?? GOLD_EMA_STOP_DEFAULT));
        setExitMode(sharedExitMode(row.exitMode));
        setSlTrail(Number(row.strategyParams?.slTrail ?? 0) >= 1);
        setMaxStop(String((usesSharedExit(row.strategyId) ? row.strategyParams?.stopLossPoints ?? row.stopLossPoints : undefined) ?? 10));
        setRunMode(runModeFromSession(row));
        setEnableTargetTrailing(row.enableTargetTrailing ?? true);
        setEnablePyramidLayers(row.enablePyramidLayers ?? false);
        setPyramidMaxLayers(String(row.pyramidMaxLayers ?? 10));
        setPyramidStepPoints(String(row.pyramidStepPoints ?? 3));
        setTrailPeakLockPct(String(row.trailPeakLockPct ?? 70));
        setTrailMinProfitLockPoints(String(row.trailMinProfitLockPoints ?? 0));
        setEnableProfitProtect(Boolean(row.enableProfitProtect));
        setProfitProtectMinPoints(String(row.profitProtectMinPoints ?? 10));
        setProfitProtectRetracePct(String(row.profitProtectRetracePct ?? 50));
        setProfitProtectBookPct(String(row.profitProtectBookPct ?? 50));
        setLossGuardForm(
          lossGuardToForm({
            enabled: row.lossGuardEnabled === true,
            bufferMode: row.lossGuardBufferMode,
            bufferPips: row.lossGuardBufferPips,
            bufferUsdPer001: row.lossGuardBufferUsd,
            reEntryDelaySec: row.lossGuardReEntryDelaySec,
            aiReentry: row.lossGuardAiReentry,
            aiReentrySlPoints: row.lossGuardAiSlPoints,
            aiReentryMinScore: row.lossGuardAiMinScore,
          }),
        );
        setEnableCapitalGrowthMode(Boolean(row.enableCapitalGrowthMode));
      } else {
        setStrategyId(DEFAULT_STRATEGY);
        setTimeframe(DEFAULT_TF);
        setSymbol(DEFAULT_SYMBOL);
        setVolumeText(String(DEFAULT_VOLUME));
        setIchimoku(ICHIMOKU_DEFAULT);
        setFvg(FVG_DEFAULT);
        setGoldEmaStop(GOLD_EMA_STOP_DEFAULT);
        setExitMode('TP1');
        setMaxStop('10');
        setRunMode('trade');
        setEnableTargetTrailing(true);
        setEnablePyramidLayers(false);
        setPyramidMaxLayers('10');
        setPyramidStepPoints('3');
        setTrailPeakLockPct('70');
        setTrailMinProfitLockPoints('0');
        setEnableProfitProtect(false);
        setProfitProtectMinPoints('10');
        setProfitProtectRetracePct('50');
        setProfitProtectBookPct('50');
        setLossGuardForm({ ...EMPTY_LOSS_GUARD_FORM });
        setEnableCapitalGrowthMode(false);
      }
    },
    [],
  );

  /** Same exit rules as the backtest: the SL, one chosen exit, and nothing else. */
  // Growth mode adds and closes trades by its own rules, which no backtest can show.
  const sharedExit = usesSharedExit(strategyId) && !(strategyId === 'XAUUSD_MRPC_SCALP' && enableCapitalGrowthMode);
  const showTrailPyramid = !sharedExit && deployUsesPyramidAndTrail(strategyId, enableCapitalGrowthMode);

  const exitSettingsBody = useMemo(
    () => ({
      enableTargetTrailing,
      trailPeakLockPct: Number(trailPeakLockPct) || 70,
      trailStepTriggerPoints: 0,
      trailStepSlPoints: 0,
      trailMinProfitLockPoints: Number(trailMinProfitLockPoints) || 0,
      enablePyramidLayers,
      pyramidMaxLayers: Math.max(1, Math.min(10, Math.floor(Number(pyramidMaxLayers) || 10))),
      pyramidStepPoints: Number(pyramidStepPoints) || 3,
      enableProfitProtect: enableTargetTrailing ? false : enableProfitProtect,
      profitProtectMinPoints: Number(profitProtectMinPoints) || 10,
      profitProtectRetracePct: Number(profitProtectRetracePct) || 50,
      profitProtectBookPct: Number(profitProtectBookPct) || 50,
      ...(() => {
        const lg = lossGuardFromForm(lossGuardForm);
        return {
          lossGuardEnabled: lg.enabled,
          lossGuardBufferPips: lg.bufferPips,
          lossGuardBufferMode: lg.bufferMode,
          lossGuardBufferUsd: lg.bufferUsdPer001,
          lossGuardReEntryDelaySec: lg.reEntryDelaySec,
          lossGuardAiReentry: lg.aiReentry,
          lossGuardAiSlPoints: lg.aiReentrySlPoints,
          lossGuardAiMinScore: lg.aiReentryMinScore,
        };
      })(),
    }),
    [
      lossGuardForm,
      enableProfitProtect,
      enableTargetTrailing,
      enablePyramidLayers,
      pyramidMaxLayers,
      pyramidStepPoints,
      profitProtectBookPct,
      profitProtectMinPoints,
      profitProtectRetracePct,
      trailPeakLockPct,
      trailMinProfitLockPoints,
    ],
  );

  const loadAll = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const [acc, cat, rows] = await Promise.all([
        apiFetch<BrokerAccount[]>('/brokers/accounts', { token }),
        apiFetch<StrategyDefinition[]>('/strategies/catalog', { token }),
        apiFetch<AutoTradeSession[]>('/auto-trade', { token }),
      ]);
      setAccounts(acc);
      setCatalog(cat);
      // The platform owner can hide a strategy: a form that starts on it moves to the first open one.
      if (cat.length) setStrategyId((current) => (cat.some((s) => s.id === current) ? current : cat[0].id));
      setSessions(rows);

      const firstConnected = acc.find((a) => a.connectionStatus === 'CONNECTED')?.id ?? '';
      setEditAccountId((current) => {
        const pick = current && acc.some((a) => a.id === current) ? current : firstConnected;
        // The form is filled when another account is picked, not on every refresh: that would undo what the user is typing.
        return pick || current;
      });
    } catch (e) {
      setError(describePlanError(e, 'Load failed'));
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
    const timer = setInterval(() => void loadAll(), 20_000);
    return () => clearInterval(timer);
  }, [loadAll]);

  useEffect(() => {
    if (editAccountId) syncFormToAccount(editAccountId, sessions);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when user picks another account
  }, [editAccountId]);

  async function postAutoTrade(
    accountId: string,
    body: {
      enabled: boolean;
      telegramAlertsEnabled: boolean;
      strategyId: string;
      symbol: string;
      volume: number;
      timeframe: number;
      preserveRuntime?: boolean;
      params?: Record<string, number>;
      stopLossPoints?: number;
      exitMode?: SharedExitMode;
      enableTargetTrailing?: boolean;
      trailPeakLockPct?: number;
      trailStepTriggerPoints?: number;
      trailStepSlPoints?: number;
      enableProfitProtect?: boolean;
      enablePyramidLayers?: boolean;
      pyramidMaxLayers?: number;
      pyramidStepPoints?: number;
      profitProtectMinPoints?: number;
      profitProtectRetracePct?: number;
      profitProtectBookPct?: number;
      lossGuardEnabled?: boolean;
      lossGuardBufferPips?: number;
      lossGuardBufferMode?: 'pips' | 'usd';
      lossGuardBufferUsd?: number;
      lossGuardReEntryDelaySec?: number;
      lossGuardAiReentry?: boolean;
      lossGuardAiSlPoints?: number;
      lossGuardAiMinScore?: number;
    },
  ) {
    return apiFetch<AutoTradeSession>('/auto-trade', {
      method: 'POST',
      token,
      body: JSON.stringify({ accountId, ...body }),
    });
  }

  /** The settings of the form, over the other parameters already saved for the strategy. */
  const strategyBody = (accountId: string) => {
    const trail = { slTrail: slTrail && !slTrailBuiltIn(strategyId) ? 1 : 0 };
    if (strategyId === GOLD_EMA_ID) return { params: { [GOLD_EMA_STOP_KEY]: Number(goldEmaStop), ...trail } };
    const session = sessionFor(accountId);
    const saved = session?.strategyId === strategyId ? session.strategyParams ?? {} : {};
    if (sharedExit) return { stopLossPoints: Number(maxStop), exitMode, params: { ...saved, stopLossPoints: Number(maxStop), ...trail } };
    if (strategyId !== ICHIMOKU_ID && strategyId !== FVG_ID) return { params: trail };
    return { params: { ...saved, ...trail, ...(strategyId === FVG_ID ? fvgToParams(fvg) : toParams(ichimoku)) } };
  };
  const formProblem = volume < 0.01 ? 'Volume must be 0.01 or more.'
    : strategyId === GOLD_EMA_ID && !goldEmaStopValid(goldEmaStop) ? GOLD_EMA_STOP_ERROR
    : sharedExit && !(Number(maxStop) >= 0.5 && Number(maxStop) <= 5000) ? 'Max SL must be 0.5 points or more.'
    : strategyId === ICHIMOKU_ID && !ichimokuValid(ichimoku) ? 'Max trades a day must be 0 to 50.' : '';

  async function startAccount(accountId: string, modeOverride?: EngineRunMode) {
    const existing = sessionFor(accountId);
    const isEditing = accountId === editAccountId;
    const mode: EngineRunMode = modeOverride ?? 'trade';
    if (isEditing && formProblem) {
      setError(formProblem);
      return;
    }
    const flags = flagsFromRunMode(mode);
    const strategy = isEditing ? strategyId : existing?.strategyId ?? DEFAULT_STRATEGY;
    const sym = isEditing ? symbol : existing?.symbol ?? DEFAULT_SYMBOL;
    const vol = isEditing ? volume : existing?.volume ?? DEFAULT_VOLUME;
    const tf = isEditing ? timeframe : existing?.timeframe ?? DEFAULT_TF;

    setBusy(accountId);
    setError('');
    try {
      const picked = catalog.find((s) => s.id === strategy);
      if (isCandlestickCatalogEntry(picked)) {
        const body = buildCandlestickConfigUpsertBody({}, {
          enabled: mode !== 'off',
          accountId,
          symbol: sym.trim().toUpperCase(),
          timeframe: chartMinutesToCandlestickTf(tf),
          notificationsEnabled: flags.telegramAlertsEnabled,
          mt5AutoTradeEnabled: flags.enabled,
          mt5Volume: Number.parseFloat(String(vol)) || 0.01,
        });
        await apiFetch(`/candlestick-strategies/${strategy}/config`, {
          method: 'PUT',
          token,
          body: JSON.stringify(body),
        });
        setError('');
        setNotice(
          mode === 'off'
            ? 'Candlestick scanner off.'
            : mode === 'telegram'
              ? 'Scanner + Telegram on.'
              : mode === 'trade'
                ? 'Scanner + MT5 auto-trade on.'
                : 'Scanner, Telegram, and MT5 auto-trade on.',
        );
        return;
      }
      const updated = await postAutoTrade(accountId, {
        ...flags,
        strategyId: strategy,
        symbol: sym,
        volume: vol,
        timeframe: tf,
        ...(isEditing ? { ...exitSettingsBody, ...strategyBody(accountId) } : {}),
      });
      setSessions((prev) => {
        const next = prev.filter((s) => s.accountId !== accountId);
        return [updated, ...next];
      });
    } catch (e) {
      setError(describePlanError(e, 'Start failed'));
    } finally {
      setBusy('');
    }
  }

  async function stopAccount(accountId: string) {
    const existing = sessionFor(accountId);
    if (!existing) return;
    setBusy(accountId);
    setError('');
    try {
      const updated = await postAutoTrade(accountId, {
        enabled: false,
        telegramAlertsEnabled: false,
        strategyId: existing.strategyId,
        symbol: existing.symbol,
        volume: existing.volume,
        timeframe: existing.timeframe ?? DEFAULT_TF,
      });
      setSessions((prev) => {
        const next = prev.filter((s) => s.accountId !== accountId);
        return [updated, ...next];
      });
    } catch (e) {
      setError(describePlanError(e, 'Stop failed'));
    } finally {
      setBusy('');
    }
  }

  async function onSaveSettings() {
    if (!editAccountId) return;
    if (formProblem) {
      setError(formProblem);
      return;
    }
    const existing = sessionFor(editAccountId);
    const running = sessionRunning(existing);
    const flags = flagsFromRunMode(runMode);
    setBusy('save');
    setError('');
    try {
      const updated = await postAutoTrade(editAccountId, {
        enabled: running ? existing!.enabled : flags.enabled,
        telegramAlertsEnabled: running ? Boolean(existing!.telegramAlertsEnabled) : flags.telegramAlertsEnabled,
        strategyId,
        symbol,
        volume,
        timeframe,
        preserveRuntime: running,
        ...exitSettingsBody,
        ...strategyBody(editAccountId),
      });
      setSessions((prev) => {
        const next = prev.filter((s) => s.accountId !== editAccountId);
        return [updated, ...next];
      });
    } catch (e) {
      setError(describePlanError(e, 'Save failed'));
    } finally {
      setBusy('');
    }
  }

  const editSession = editAccountId ? sessionFor(editAccountId) : undefined;

  return (
    <Screen scroll>
      <MarketSwitch />
      <View>
        <Eyebrow>AI EXECUTION</Eyebrow>
        <Title>Auto trade</Title>
        <Hint>
          Multiple accounts can run together — each account has its own strategy and timeframe. Backend runs every ~45s
          per active session.
        </Hint>
      </View>

      <PlanUsageBanner />

      <Text style={styles.summary}>
        <Text style={styles.summaryStrong}>{runningCount}</Text>
        {` / ${connected.length} accounts running · MetaRPC: one connected terminal per account`}
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {connected.length === 0 ? (
        <Card>
          <Text style={styles.warn}>Connect MT5 accounts on the web app, then pull to refresh Accounts tab.</Text>
        </Card>
      ) : (
        <>
          <Text style={styles.sectionTitle}>Accounts — start / stop</Text>
          {connected.map((acc) => {
            const row = sessionFor(acc.id);
            const on = sessionRunning(row);
            const label = brokerAccountLabel(acc);
            const meta = row
              ? `${on ? '' : 'Stopped · last setup: '}${strategyName(catalog, row.strategyId)} · ${row.symbol} · ${timeframeLabel(row.timeframe ?? DEFAULT_TF)}`
              : 'Not configured — tap Start (uses setup below if selected)';
            return (
              <Card key={acc.id}>
                <View style={styles.cardHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.accName}>{label}</Text>
                    <Text style={styles.accMeta}>{meta}</Text>
                    {fusionLots[acc.id] ? (
                      <Text style={styles.signal}>Fusion AI Agent auto trade on · {fusionLots[acc.id]} lot</Text>
                    ) : null}
                    {row?.lastSignal && on ? (
                      <Text style={styles.signal}>Signal: {row.lastSignal}</Text>
                    ) : null}
                    {row?.lastError && on ? <Text style={styles.warnSmall}>{row.lastError}</Text> : null}
                  </View>
                  <View style={[styles.statusDot, on ? styles.statusOn : styles.statusOff]} />
                </View>
                <View style={styles.cardActions}>
                  {on ? (
                    <PrimaryButton
                      fill
                      label="Stop"
                      variant="danger"
                      disabled={!!busy}
                      loading={busy === acc.id}
                      onPress={() => void stopAccount(acc.id)}
                    />
                  ) : (
                    <PrimaryButton
                      fill
                      label="Start"
                      disabled={!!busy}
                      loading={busy === acc.id}
                      onPress={() => void startAccount(acc.id)}
                    />
                  )}
                  <PrimaryButton
                    fill
                    label="Setup"
                    variant="ghost"
                    disabled={!!busy}
                    onPress={() => setEditAccountId(acc.id)}
                  />
                </View>
              </Card>
            );
          })}

          <Text style={styles.sectionTitle}>Setup — selected account</Text>
          <Card>
            <Text style={styles.label}>Edit account</Text>
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={editAccountId}
                onValueChange={(v) => setEditAccountId(String(v))}
                dropdownIconColor={colors.mint}
                style={styles.picker}
              >
                {connected.map((a) => (
                  <Picker.Item key={a.id} label={brokerAccountLabel(a)} value={a.id} />
                ))}
              </Picker>
            </View>

            <Text style={styles.label}>Strategy</Text>
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={strategyId}
                onValueChange={(v) => {
                  const nextId = String(v);
                  setStrategyId(nextId);
                  setTimeframe(defaultTimeframeForStrategy(nextId));
                  // The backtest uses the strategy's own SL when none is typed: start with the same one.
                  setMaxStop(String(catalog.find((s) => s.id === nextId)?.defaults?.stopLossPoints || 10));
                }}
                dropdownIconColor={colors.mint}
                style={styles.picker}
              >
                {catalog.map((s) => (
                  <Picker.Item key={s.id} label={s.name} value={s.id} />
                ))}
              </Picker>
            </View>

            <Text style={styles.label}>Timeframe</Text>
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={timeframe}
                onValueChange={(v) => setTimeframe(Number(v))}
                dropdownIconColor={colors.mint}
                style={styles.picker}
              >
                {TIMEFRAME_OPTIONS.map((t) => (
                  <Picker.Item key={t.value} label={t.label} value={t.value} />
                ))}
              </Picker>
            </View>

            <TipLabel k="atVolume" style={styles.fieldLabel}>Volume (lots; pyramid base, add-ons decrease by broker step)</TipLabel>
            <TextInput
              style={styles.input}
              value={volumeText}
              onChangeText={setVolumeText}
              keyboardType="decimal-pad"
              placeholder="0.01"
              placeholderTextColor={colors.quiet}
            />

            {sharedExit ? (
              <>
                <Hint>
                  Auto trade takes the trades of the backtest: same entry, SL and targets.
                  {strategyId === 'XAUUSD_SESSION_BREAKOUT' || slTrail ? '' : ' As in the backtest, the SL moves up behind the best price of the trade.'} More than
                  one trade can be open. Pyramid layers, profit protection and re-entry are not used. Expect less profit than the backtest: it
                  assumes the best order of prices inside each candle. Try a demo account first. Settings are used from the next trade.
                </Hint>
                <Text style={styles.fieldLabel}>Max SL per trade (points)</Text>
                <TextInput
                  style={styles.input} value={maxStop} onChangeText={setMaxStop} keyboardType="decimal-pad"
                  accessibilityLabel="Maximum stop loss per trade in price points"
                />
                <Text style={styles.fieldLabel}>Exit</Text>
                <View style={styles.pickerWrap}>
                  <Picker
                    selectedValue={exitMode} onValueChange={(value) => setExitMode(sharedExitMode(value))}
                    dropdownIconColor={colors.mint} style={styles.picker}
                  >
                    {SHARED_EXIT_OPTIONS.map((option) => <Picker.Item key={option.value} label={option.label} value={option.value} />)}
                  </Picker>
                </View>
              </>
            ) : null}

            {isCandlestickCatalogEntry(catalog.find((s) => s.id === strategyId)) || (strategyId === 'XAUUSD_MRPC_SCALP' && enableCapitalGrowthMode) ? null : (
              <SlTrailField
                value={slTrail} onChange={setSlTrail} minLot="0.01 lot" builtIn={slTrailBuiltIn(strategyId)}
                note="With one target, TP1 is halfway to it; without a target it is 1:1. Used from the next trade."
              />
            )}

            {strategyId === ICHIMOKU_ID ? (
              <>
                <Hint>
                  Real orders go to this MT5 account: on a real account that is real money, so try a demo account first. The SL is placed
                  at the broker. The target is the opposite cloud cross (leading span A / span B): it closes the whole trade and opens
                  the other side. Any lot size works. Settings are used from the next trade.
                </Hint>
                <IchimokuFields value={ichimoku} onChange={setIchimoku} />
              </>
            ) : null}

            {strategyId === GOLD_EMA_ID ? (
              <>
              <Hint>
                Real orders go to this MT5 account. Gold, 15 minutes. EMA 40 crossing above EMA 75 opens a BUY and closes the SELL; crossing below opens a SELL and closes the BUY. The SL is at the broker; a new SL is used from the next trade. About 7 of 10 trades lose; the profit comes from a few long trends.
              </Hint>
              <Text style={styles.fieldLabel}>SL (points, 5 to 500)</Text>
              <TextInput
                style={styles.input} value={goldEmaStop} onChangeText={setGoldEmaStop} keyboardType="decimal-pad"
                accessibilityLabel="Stop loss in price points"
              />
              <Hint>{goldEmaStopNote(goldEmaStop)}</Hint>
              </>
            ) : null}

            {strategyId === FVG_ID ? (
              <>
                <Hint>
                  Choose which entries the robot takes. Breakaway is off by default because it lost in our tests. The SL is at most 10
                  points and the whole trade closes at TP2. Settings are used from the next trade.
                </Hint>
                <FvgFields value={fvg} onChange={setFvg} />
              </>
            ) : null}

            {showTrailPyramid ? (
              <>
                <View style={styles.switchRow}>
                  <TipLabel k="atPyramid" style={styles.label}>Enable pyramid entries</TipLabel>
                  <Switch
                    value={enablePyramidLayers}
                    onValueChange={setEnablePyramidLayers}
                    trackColor={{ false: colors.line, true: colors.mintDim }}
                    thumbColor={enablePyramidLayers ? colors.mint : colors.quiet}
                  />
                </View>
                <TipLabel k="atMaxLayers" style={styles.fieldLabel}>Maximum layers including first entry (1–10)</TipLabel>
                <TextInput
                  style={styles.input}
                  value={pyramidMaxLayers}
                  onChangeText={setPyramidMaxLayers}
                  keyboardType="number-pad"
                  editable={enablePyramidLayers}
                  placeholder="10"
                  placeholderTextColor={colors.quiet}
                />
                <TipLabel k="atLayerStep" style={styles.fieldLabel}>Add next layer after (points)</TipLabel>
                <TextInput
                  style={styles.input}
                  value={pyramidStepPoints}
                  onChangeText={setPyramidStepPoints}
                  keyboardType="decimal-pad"
                  editable={enablePyramidLayers}
                  placeholder="3"
                  placeholderTextColor={colors.quiet}
                />
              </>
            ) : null}

            <Pressable accessibilityRole="link" onPress={() => router.push('/(menu)/forex-strategies')}>
              <Text style={styles.warnSmall}>
                Auto trade only trades on MT5. Telegram alerts are on Forex Strategies ›
              </Text>
            </Pressable>

            {editSession?.enabled && editSession.strategyId !== strategyId ? (
              <Text style={styles.warnSmall}>
                Account is running {strategyName(catalog, editSession.strategyId)}. Save applies strategy only after Stop
                or uses preserve while running.
              </Text>
            ) : null}
          </Card>

          {showTrailPyramid ? (
            <>
          <Text style={styles.sectionTitle}>Exits & profit protect</Text>
          <Card>
            <View style={styles.switchRow}>
              <TipLabel k="atTrailing" style={styles.label}>Backtest exits (peak trail SL)</TipLabel>
              <Switch
                value={enableTargetTrailing}
                onValueChange={(v) => {
                  setEnableTargetTrailing(v);
                  if (v) setEnableProfitProtect(false);
                }}
                trackColor={{ false: colors.line, true: colors.mintDim }}
                thumbColor={enableTargetTrailing ? colors.mint : colors.quiet}
              />
            </View>
            <TipLabel k="atTrailLock" style={styles.fieldLabel}>Wick high — lock % (e.g. 70)</TipLabel>
            <TextInput
              style={styles.input}
              value={trailPeakLockPct}
              onChangeText={setTrailPeakLockPct}
              keyboardType="number-pad"
              editable={enableTargetTrailing}
              placeholder="70"
              placeholderTextColor={colors.quiet}
            />
            <TipLabel k="atMinBook" style={styles.fieldLabel}>Min profit lock (pts, e.g. 1)</TipLabel>
            <TextInput
              style={styles.input}
              value={trailMinProfitLockPoints}
              onChangeText={setTrailMinProfitLockPoints}
              keyboardType="decimal-pad"
              editable={enableTargetTrailing}
              placeholder="1"
              placeholderTextColor={colors.quiet}
            />
            <View style={styles.switchRow}>
              <TipLabel k="ppMain" style={styles.label}>Retrace partial close</TipLabel>
              <Switch
                value={enableProfitProtect}
                onValueChange={setEnableProfitProtect}
                disabled={enableTargetTrailing}
                trackColor={{ false: colors.line, true: colors.mintDim }}
                thumbColor={enableProfitProtect ? colors.mint : colors.quiet}
              />
            </View>
            <TipLabel k="ppMinPeak" style={styles.fieldLabel}>Profit protect min (pts)</TipLabel>
            <TextInput
              style={styles.input}
              value={profitProtectMinPoints}
              onChangeText={setProfitProtectMinPoints}
              keyboardType="decimal-pad"
              editable={enableProfitProtect && !enableTargetTrailing}
              placeholderTextColor={colors.quiet}
            />
            <TipLabel k="ppBookRetrace" style={styles.fieldLabel}>Retrace % (trigger)</TipLabel>
            <TextInput
              style={styles.input}
              value={profitProtectRetracePct}
              onChangeText={setProfitProtectRetracePct}
              keyboardType="number-pad"
              editable={enableProfitProtect && !enableTargetTrailing}
              placeholderTextColor={colors.quiet}
            />
            <TipLabel k="ppBookVolume" style={styles.fieldLabel}>Book % (lots)</TipLabel>
            <TextInput
              style={styles.input}
              value={profitProtectBookPct}
              onChangeText={setProfitProtectBookPct}
              keyboardType="number-pad"
              editable={enableProfitProtect && !enableTargetTrailing}
              placeholderTextColor={colors.quiet}
            />
            <LossGuardFields value={lossGuardForm} onChange={setLossGuardForm} disabled={!!busy} />
            <Hint>Early exit works only when the session holds one bot position (not basket / capital growth).</Hint>
          </Card>
            </>
          ) : null}

          <PrimaryButton
            label="Save setup for this account"
            variant="ghost"
            onPress={() => void onSaveSettings()}
            loading={busy === 'save'}
            disabled={!editAccountId || !!busy}
          />

          <Text style={styles.sectionTitle}>Trade history</Text>
          <BrokerTradeHistory limit={50} />
        </>
      )}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  summary: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  summaryStrong: { color: theme.mint, fontWeight: '700' },
  sectionTitle: { color: theme.text, fontSize: 14, fontWeight: '600', marginTop: 4 },
  label: { color: theme.muted, fontSize: 12, marginTop: 4 },
  pickerWrap: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: theme.bg,
  },
  picker: { color: theme.text },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  modeChip: {
    ...buttonLayout.chip,
    borderWidth: 1,
    borderColor: theme.line,
  },
  modeChipActive: { borderColor: theme.mint, backgroundColor: theme.mintDim },
  modeChipText: buttonLabelText('chip', theme.text),
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  accName: { color: theme.text, fontSize: 15, fontWeight: '600' },
  accMeta: { color: theme.muted, fontSize: 12, marginTop: 4 },
  signal: { color: theme.mint, fontSize: 11, marginTop: 4 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  statusOn: { backgroundColor: theme.mint },
  statusOff: { backgroundColor: theme.quiet },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  warn: { color: theme.red, fontSize: 13 },
  warnSmall: { color: theme.red, fontSize: 11, marginTop: 8 },
  error: { color: theme.red, fontSize: 12 },
  notice: { color: theme.mint, fontSize: 12, marginBottom: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  fieldLabel: { color: theme.muted, fontSize: 11, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 14,
    backgroundColor: theme.bg,
    marginTop: 4,
  },
  });
}
