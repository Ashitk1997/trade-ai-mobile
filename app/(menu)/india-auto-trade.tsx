import * as Linking from 'expo-linking';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { BulkLine, BulkTrail } from '@/components/IndiaBulk';
import { IndiaBacktest } from '@/components/IndiaBacktest';
import { IndiaOrderTest } from '@/components/IndiaOrderTest';
import { IndiaPreview } from '@/components/IndiaPreview';
import { SlTrailField, slTrailBuiltIn } from '@/components/SlTrailField';
import { TargetField } from '@/components/TargetField';
import { IndiaStrategyConfig } from '@/components/IndiaStrategyConfig';
import { IndiaTrailFields, TRAIL_OFF, trailChange, type TrailInput, trailSettings, trailValid } from '@/components/IndiaTrailFields';
import { alpha, Badge, type BadgeTone, EmptyBox, LevelBar, SectionTitle } from '@/components/IndiaUi';
import { TelegramOnly } from '@/components/TelegramOnly';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { IndiaIndexPicker, IndiaStrategyPicker } from '@/components/IndiaIndexPicker';
import {
  addForEach, changeEach, combos, initialPicks, initialStrategies, joinResults, pickerNotes, picksValid, raisedNote, rowBody, type Combo,
} from '@/lib/india-index-picks';
import { aboutPremium, changedOptions } from '@/lib/ichimoku-options';
import { alertsFetch } from '@/lib/india-strategies';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import {
  exitLabel, indiaFetch, istTime, loginReturn, openPnl, rupees, trailText,
  type IndiaDeployment, type IndiaOverview, type IndiaTrade,
} from '@/lib/india-auto-trade';

const REFRESH_MS = 3_000;

type Act = (path: string, method: string, body?: unknown) => Promise<boolean>;
type SectionProps = { data: IndiaOverview; busy: boolean; act: Act };
type AddMany = (rows: Combo[], trail: Record<string, unknown>, targetR: number, alerts: boolean) => Promise<boolean>;

/** Android reports the broker's return both as a link and as the browser result. Each id is used once. */
const usedTokenIds = new Set<string>();

/** `header`: shown first (the Forex | India switch when this screen is in the Auto tab). */
export default function IndiaAutoTradeScreen({ header }: { header?: ReactNode } = {}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  /** Strategy whose settings are open. */
  const [configId, setConfigId] = useState('');
  const [data, setData] = useState<IndiaOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [confirmLive, setConfirmLive] = useState<{ id: string; name: string; lots: number } | null>(null);
  const [tab, setTab] = useState<Tab>('live');

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await indiaFetch<IndiaOverview>('overview', token));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India auto trade.');
    }
  }, [token]);

  // Poll only while this screen is in front. The next call starts after the previous one ends.
  useFocusEffect(
    useCallback(() => {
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
    }, [load]),
  );

  const act: Act = async (path, method, body) => {
    if (!token) return false;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      await indiaFetch(path, token, method, body);
      await load();
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Request failed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** One strategy row per ticked index, with `alerts` also a Telegram alert each; true when anything was added. */
  const addMany: AddMany = async (rows, trail, targetR, alerts) => {
    if (!token) return false;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const trades = await addForEach(
        rows, (row) => indiaFetch('deployments', token, 'POST', { ...rowBody(row), ...trail, ...(targetR && !row.fixedTarget ? { targetR } : {}), ...(row.stopPoints ? { stopPoints: row.stopPoints } : {}) }), alerts ? 'Auto trade' : '',
      );
      // Alerts go to the default Telegram group; the trailing stop, the SL and the target are only for trading.
      const sent = alerts
        ? await addForEach(rows.filter((row) => !row.tradeOnly), (row) => alertsFetch('settings', token, 'POST', rowBody(row)), 'Alerts')
        : { added: [], notice: '', error: '' };
      await load();
      const result = joinResults(trades, sent, { notice: raisedNote(rows), error: '' });
      setNotice(result.notice);
      setActionError(result.error);
      return result.added.length > 0;
    } finally {
      setBusy(false);
    }
  };

  async function finishLogin(params: Record<string, unknown> | null | undefined) {
    const back = loginReturn(params);
    const id = back ? (back.tokenId ?? back.request_token ?? back.auth_token) : '';
    if (!back || !id || usedTokenIds.has(id)) return;
    usedTokenIds.add(id);
    await act('account/login/finish', 'POST', back);
  }

  /** Opens the broker's own login page (mobile number, OTP). This app never sees what is entered there. */
  async function login(brokerId: string, clientId: string) {
    if (!token) return;
    setBusy(true);
    setActionError('');
    try {
      const { url } = await indiaFetch<{ url: string }>('account/login', token, 'POST', { brokerId, clientId });
      const result = await WebBrowser.openAuthSessionAsync(url, Linking.createURL('india-auto-trade'));
      if (result.type === 'success') await finishLogin(Linking.parse(result.url).queryParams);
      else await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Broker login failed.');
    } finally {
      setBusy(false);
    }
  }

  const returned = useLocalSearchParams<{ tokenId?: string; request_token?: string; auth_token?: string; refresh_token?: string; feed_token?: string }>();
  const returnedId = returned.tokenId ?? returned.request_token ?? returned.auth_token;
  useEffect(() => {
    if (token) void finishLogin(returned);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, returnedId]);

  /** One change on many strategies at once. */
  async function changeAll<T>(rows: T[], nameOf: (row: T) => string, send: (row: T) => Promise<unknown>, done: string) {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const result = await changeEach(rows, nameOf, send, done);
      await load();
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const strategyName = (id: string) => data?.options.strategies.find((s) => s.id === id)?.name ?? id;
  const rowName = (row: IndiaDeployment) => `${strategyName(row.strategyId)} ${row.underlying}`;
  const deployments = data?.deployments ?? [];
  /** Real orders are started one by one, never with "Start all". */
  const startable = deployments.filter((row) => !row.enabled && row.mode !== 'LIVE');
  const stepRows = deployments.filter((row) => !slTrailBuiltIn(row.strategyId));
  const trailRows = deployments.filter((row) => !data?.options.strategies.find((s) => s.id === row.strategyId)?.noTrail);
  const setRunning = (enabled: boolean) => void changeAll(
    enabled ? startable : deployments.filter((row) => row.enabled), rowName, (row) => indiaFetch(`deployments/${row._id}`, token!, 'PATCH', { enabled }), enabled ? 'Started' : 'Stopped',
  );
  const setSlTrail = (slTrail: boolean) => void changeAll(
    stepRows.filter((row) => Boolean(row.slTrail) !== slTrail), rowName, (row) => indiaFetch(`deployments/${row._id}`, token!, 'PATCH', { slTrail }), slTrail ? 'SL trail at TP1 on' : 'SL trail at TP1 off',
  );
  const setTrail = (trail: TrailInput) => void changeAll(
    trailRows.filter((row) => Object.keys(trailChange(row, trail)).length), rowName, (row) => indiaFetch(`deployments/${row._id}`, token!, 'PATCH', trailChange(row, trail)), trail.on ? 'Trailing SL (R) set' : 'Trailing SL (R) off',
  );
  const tone = (value: number) => (value > 0 ? styles.profit : value < 0 ? styles.loss : null);
  const open = data?.active.filter((t) => t.status === 'OPEN') ?? [];
  const floating = open.reduce((sum, t) => sum + openPnl(t), 0);
  const preview = data && !data.planAllowed && !data.deployments.length && !data.active.length && !data.history.length;
  const running = data?.deployments.filter((d) => d.enabled).length ?? 0;
  const winRate = data?.totals.trades ? Math.round((100 * data.totals.wins) / data.totals.trades) : 0;
  const brokerNeedsLogin = data?.options.brokers.find((b) => b.id === data.account?.brokerId)?.needsLogin ?? true;
  /** Nothing works without the broker, so then it comes first. */
  const brokerFirst = !data?.account || (brokerNeedsLogin && new Date(data.account.tokenExpiresAt).getTime() <= Date.now());
  /** Live controls only show when the server allows live trading. */
  const showLive = !!data?.live && data.live.server !== 'off';
  const brokerName = data?.account ? data.options.brokers.find((b) => b.id === data.account!.brokerId)?.name ?? data.account.brokerId : '';

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {header}
      {loadError ? <Text style={styles.loss}>{loadError}{data ? ' Showing the last known data.' : ''}</Text> : null}
      {actionError ? <Text style={styles.loss} accessibilityLiveRegion="polite">{actionError}</Text> : null}
      {notice ? <Text style={styles.profit} accessibilityLiveRegion="polite">{notice}</Text> : null}
      {!data && !loadError ? <ActivityIndicator style={styles.spinner} /> : null}

      {data && preview && token ? <IndiaPreview data={data} token={token} /> : null}

      {data && !preview ? (
        <>
          {!data.engineRunning ? (
            <Text style={styles.loss}>
              The trading engine is not running. No setup is checked and open trades are not closed until it is started.
            </Text>
          ) : null}
          {!data.planAllowed ? (
            <View style={styles.upsell}>
              <Text style={styles.cardTitle}>Your plan does not include India auto trade</Text>
              <Text style={styles.muted}>Nothing new is traded. Open trades are still managed to their stop, target or 3:15.</Text>
              <PrimaryButton
                label="See plans"
                onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: 'india_auto_trade' } })}
              />
            </View>
          ) : null}

          <View style={styles.bar}>
            <View style={styles.row}>
              <Text style={styles.barTitle}>India Index Options</Text>
              <Pressable
                accessibilityRole="button" accessibilityLabel="Stop everything" disabled={busy}
                style={styles.stopBtn} onPress={() => setConfirmStop(true)}
              >
                <Text style={styles.stopText}>Stop all</Text>
              </Pressable>
            </View>
            <View style={styles.pills}>
              {data.deployments.some((d) => d.enabled && d.mode === 'LIVE') ? <Badge label="⚡ Live" tone="bad" /> : null}
              {data.deployments.some((d) => d.enabled && d.mode === 'LIVE') && !data.deployments.some((d) => d.enabled && d.mode !== 'LIVE')
                ? null : <Badge label="Paper" tone="warn" />}
              <Badge label={data.engineRunning ? '● Engine on' : '● Engine off'} tone={data.engineRunning ? 'good' : 'bad'} />
              <Badge label={data.account ? brokerName : 'No broker'} tone={data.account ? 'good' : 'bad'} />
            </View>
            <View style={styles.barStats}>
              <BarStat label="Open P&L" value={rupees(floating)} style={tone(floating)} />
              <BarStat label="Closed P&L" value={rupees(data.totals.pnl)} style={tone(data.totals.pnl)} />
              <BarStat label="Win rate" value={data.totals.trades ? `${winRate}%` : '—'} sub={`${data.totals.wins}/${data.totals.trades}`} />
              <BarStat label="Running" value={`${running}`} sub={`of ${data.deployments.length}`} />
            </View>
          </View>

          {data.live?.haltedToday ? (
            <Text style={styles.loss}>
              The daily loss limit for live trading was reached. Live trades were sold and no new live trade is bought until tomorrow.
            </Text>
          ) : null}

          {brokerFirst ? (
            <>
              <SectionTitle title="Broker" />
              <BrokerCard data={data} busy={busy} act={act} login={login} />
            </>
          ) : null}

          <View style={styles.tabs} accessibilityRole="tablist">
            {([
              ['live', 'Live', data.active.length],
              ['strategies', 'Strategies', data.deployments.length],
              ['history', 'History', data.history.length],
              ['backtest', 'Backtest', 0],
            ] as [Tab, string, number][]).map(([id, label, count]) => (
              <Pressable
                key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
                style={[styles.tab, tab === id && styles.tabOn]} onPress={() => setTab(id)}
              >
                <Text style={[styles.tabText, tab === id && styles.tabTextOn]} numberOfLines={1}>{label}{count ? ` ${count}` : ''}</Text>
              </Pressable>
            ))}
          </View>

          {tab === 'live' ? (
            <>
              {data.active.length === 0 ? (
                <EmptyBox>
                  {running ? `No trade right now. ${running} ${running === 1 ? 'strategy is' : 'strategies are'} watching the index.` : 'No strategy is running. Start one in Strategies.'}
                </EmptyBox>
              ) : null}
              {data.active.map((t) => {
                const isOpen = t.status === 'OPEN';
                const pnl = openPnl(t);
                return (
                  <View key={t._id} style={[styles.trade, isOpen ? (pnl >= 0 ? styles.tradeUp : styles.tradeDown) : styles.tradeWait]}>
                    <View style={styles.row}>
                      <View style={styles.inline}>
                        <OptionName trade={t} />
                        {t.mode === 'LIVE' ? <Badge label="LIVE" tone="bad" /> : null}
                      </View>
                      <Text style={[styles.pnl, isOpen ? tone(pnl) : styles.waitText]}>{isOpen ? rupees(pnl) : 'Waiting'}</Text>
                    </View>
                    <View style={styles.row}>
                      <View style={styles.flex}>
                        <Text style={styles.lots}>{lotsText(t)}</Text>
                        <Text style={styles.muted}>
                          {t.liveStep === 'ENTERING' ? 'Buying at the broker…'
                            : isOpen ? `Buy ${t.entryPrice} → Now ${t.lastPrice ?? '—'}` : `Waiting for index ${t.spotEntry}`}
                        </Text>
                      </View>
                      {isOpen ? (
                        <Pressable
                          accessibilityRole="button" disabled={busy || t.exitRequested || t.liveStep === 'EXITING'}
                          style={[styles.smallBtn, (busy || t.exitRequested || t.liveStep === 'EXITING') && styles.disabled]}
                          onPress={() => void act(`trades/${t._id}/close`, 'POST')}
                        >
                          <Text style={styles.smallBtnText}>{t.exitRequested || t.liveStep === 'EXITING' ? 'Closing…' : 'Close'}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <LevelBar trade={t} />
                    <Text style={styles.quiet}>
                      {strategyName(t.strategyId)} · {t.timeframe}m
                      {isOpen && t.lastSpot !== undefined ? ` · Index ${t.lastSpot}` : ''}
                      {t.spotTarget1 === undefined ? '' : t.target1Done ? (t.target1Quantity ? ` · TP1 hit, ${t.target1Quantity} sold at ${t.target1Price}` : ' · TP1 hit, lot held') : ` · TP1 ${t.spotTarget1}${aboutPremium(t.premiumTarget1)}`}
                      {t.partSales?.length ? ` · ${t.target1Quantity} sold at ${Math.round((t.target1Price ?? 0) * 100) / 100}` : ''}
                      {t.trailDistanceR === undefined ? '' : ` · Trail ${trailText(t)}`}
                    </Text>
                    {t.orderText ? <Text style={styles.muted}>{t.orderText}</Text> : null}
                    {t.mode === 'LIVE' && t.liveError ? <Text style={styles.loss}>{t.liveError}</Text> : null}
                  </View>
                );
              })}
              {data.refused?.length ? <SectionTitle title="Live orders not placed or filled (7 days)" /> : null}
              {data.refused?.map((t) => (
                <View key={t._id} style={[styles.trade, styles.tradeDown]}>
                  <View style={styles.row}>
                    <OptionName trade={t} />
                    <Badge label={exitLabel(t.exitReason)} tone="bad" />
                  </View>
                  {t.orderText ? <Text style={styles.muted}>{t.orderText}</Text> : null}
                  {t.liveError ? <Text style={styles.loss}>{t.liveError}</Text> : null}
                  <Text style={styles.quiet}>{strategyName(t.strategyId)} · {t.timeframe}m · {t.lots} {t.lots === 1 ? 'lot' : 'lots'} · {istTime(t.updatedAt)}</Text>
                </View>
              ))}
            </>
          ) : null}

          {tab === 'strategies' ? (
            <>
              {brokerFirst ? null : (
                <>
                  <SectionTitle title="Broker" />
                  <BrokerCard data={data} busy={busy} act={act} login={login} />
                </>
              )}
              {data.deployments.length === 0 ? <EmptyBox>No strategy added yet.</EmptyBox> : null}
              {deployments.length > 1 ? (
                <>
                  <BulkLine
                    label="Strategies" note={deployments.some((row) => !row.enabled && row.mode === 'LIVE') ? 'start LIVE ones one by one' : undefined} on={running} total={deployments.length}
                    startable={data.account && data.planAllowed ? startable.length : 0} busy={busy} onText="Start all" offText="Stop all" onSet={setRunning}
                    confirmOff="No new trade is taken until you start them again, and setups that still wait for their entry are cancelled. Open trades are managed to their exit."
                  />
                  {stepRows.length ? (
                    <BulkLine
                      label="SL trail at TP1" note="closes 50% at TP1 and moves the SL to the entry" on={stepRows.filter((row) => row.slTrail).length}
                      total={stepRows.length} busy={busy} onSet={setSlTrail}
                    />
                  ) : null}
                  {trailRows.length ? (
                    <BulkTrail on={trailRows.filter((row) => row.trailDistanceR !== undefined).length} total={trailRows.length} busy={busy} onApply={setTrail} />
                  ) : null}
                </>
              ) : null}
              {data.deployments.map((row) => {
                const blocked = !row.enabled && (!data.account || !data.planAllowed);
                const rate = row.stats.trades ? Math.round((100 * row.stats.wins) / row.stats.trades) : 0;
                const name = strategyName(row.strategyId);
                return (
                  <View key={row._id} style={[styles.strat, row.enabled && styles.stratOn]}>
                    <View style={styles.row}>
                      <View style={styles.flex}>
                        <Text style={styles.cardTitle} numberOfLines={1}>{name}</Text>
                        <View style={styles.inline}>
                          <IndexChip underlying={row.underlying} />
                          <Text style={styles.muted}>{row.timeframe}m · {row.lots} {row.lots === 1 ? 'lot' : 'lots'}{row.entryUntil ? ` · till ${row.entryUntil}` : ''}{row.trailDistanceR === undefined ? '' : ' · Trail'}{changedOptions(row) ? ` · ${changedOptions(row)}` : ''}</Text>
                          {row.mode === 'LIVE' ? <Badge label="LIVE" tone="bad" /> : null}
                        </View>
                      </View>
                      <Switch
                        accessibilityLabel={`${row.enabled ? 'Stop' : 'Start'} ${name}`}
                        value={row.enabled}
                        disabled={busy || blocked}
                        onValueChange={(enabled) => void act(`deployments/${row._id}`, 'PATCH', { enabled })}
                        trackColor={{ true: colors.accentDim, false: colors.line }}
                        thumbColor={row.enabled ? colors.accent : colors.muted}
                      />
                    </View>
                    <View style={styles.row}>
                      <Text style={styles.muted}>
                        P&L <Text style={[styles.num, tone(row.stats.pnl)]}>{rupees(row.stats.pnl)}</Text>
                        {'   '}Trades <Text style={styles.num}>{row.stats.trades}{row.stats.trades ? ` · ${rate}%` : ''}</Text>
                      </Text>
                      {!row.enabled ? (
                        <Pressable
                          accessibilityRole="button" accessibilityLabel={`Remove ${name}`} disabled={busy}
                          onPress={() => void act(`deployments/${row._id}`, 'DELETE')}
                        >
                          <Text style={styles.remove}>Remove</Text>
                        </Pressable>
                      ) : <Text style={styles.on}>Running</Text>}
                    </View>
                    <Pressable
                      accessibilityRole="button" accessibilityLabel={`Configuration of ${name}`} accessibilityState={{ expanded: configId === row._id }}
                      style={styles.smallBtn} onPress={() => setConfigId(configId === row._id ? '' : row._id)}
                    >
                      <Text style={styles.smallBtnText}>⚙ Configuration</Text>
                    </Pressable>
                    {configId === row._id ? (
                      <IndiaStrategyConfig
                        row={row} strategy={data.options.strategies.find((s) => s.id === row.strategyId)} busy={busy}
                        liveMaxLots={row.mode === 'LIVE' ? data.live?.maxLots : undefined}
                        onSave={(body) => act(`deployments/${row._id}`, 'PATCH', body)} onClose={() => setConfigId('')}
                      />
                    ) : null}
                    {showLive ? (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy || (row.mode !== 'LIVE' && !data.live?.allowed)}
                        style={[styles.smallBtn, row.mode !== 'LIVE' && styles.liveBtn, (busy || (row.mode !== 'LIVE' && !data.live?.allowed)) && styles.disabled]}
                        onPress={() => (row.mode === 'LIVE'
                          ? void act(`deployments/${row._id}`, 'PATCH', { mode: 'PAPER' })
                          : setConfirmLive({ id: row._id, name, lots: row.lots }))}
                      >
                        <Text style={[styles.smallBtnText, row.mode !== 'LIVE' && styles.liveText]}>
                          {row.mode === 'LIVE' ? 'Switch to paper' : '⚡ Go live'}
                        </Text>
                      </Pressable>
                    ) : null}
                    {row.enabled && row.note && !row.lastError ? <Text style={styles.quiet}>{row.note}</Text> : null}
                    {row.enabled && row.lastError ? <Text style={styles.loss}>{row.lastError}</Text> : null}
                    {!row.enabled && !data.account ? <Text style={styles.quiet}>Connect a broker to start.</Text> : null}
                  </View>
                );
              })}
              {showLive && data.live ? <LiveLimits data={data} busy={busy} act={act} /> : null}
              {data.account && token ? (
                <IndiaOrderTest underlyings={data.options.underlyings} brokerName={brokerName} token={token} busy={busy} />
              ) : null}
              <AddStrategy data={data} busy={busy} act={act} addMany={addMany} />
            </>
          ) : null}

          {tab === 'history' ? (
            <>
              {data.history.length === 0 ? <EmptyBox>No closed trades yet.</EmptyBox> : null}
              {data.history.map((t) => (
                <View key={t._id} style={styles.hist}>
                  <View style={styles.row}>
                    <View style={styles.inline}>
                      <OptionName trade={t} />
                      {t.mode === 'LIVE' ? <Badge label="LIVE" tone="bad" /> : null}
                    </View>
                    <Text style={[styles.num, tone(t.pnl ?? 0)]}>{t.pnl === undefined ? '—' : rupees(t.pnl)}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.muted} numberOfLines={1}>{lotsText(t)} · {t.entryPrice} → {t.target1Price !== undefined ? `${Math.round((t.target1Price ?? 0) * 100) / 100} / ` : ''}{t.exitPrice ?? '—'}</Text>
                    <Badge label={exitLabel(t.exitReason, t.target1Done)} tone={reasonTone(t.exitReason)} />
                  </View>
                  <Text style={styles.quiet}>{strategyName(t.strategyId)} · {t.timeframe}m · {istTime(t.exitAt)}</Text>
                </View>
              ))}
              {data.history.length ? <Text style={styles.quiet}>Last 100 trades, before brokerage and taxes.</Text> : null}
            </>
          ) : null}

          {tab === 'backtest' && token ? <IndiaBacktest data={data} token={token} /> : null}
        </>
      ) : null}

      <ConfirmActionModal
        visible={confirmStop}
        title="Stop everything?"
        message="All strategies stop, waiting setups are cancelled and open trades are sold at the next price. Live trades are sold with real orders."
        confirmLabel="Stop all"
        onClose={() => setConfirmStop(false)}
        onConfirm={() => {
          setConfirmStop(false);
          void act('stop-all', 'POST');
        }}
      />
      <ConfirmActionModal
        visible={confirmLive !== null}
        title={`Trade ${confirmLive?.name ?? ''} live?`}
        message={`From the next setup this strategy buys and sells real options in your broker account (${confirmLive?.lots ?? 0} ${confirmLive?.lots === 1 ? 'lot' : 'lots'}), with a stop order at the broker. Losses are real. Live trades stop for the day at a loss of ${rupees(data?.live?.maxDailyLoss ?? 0)}.`}
        confirmLabel="Yes, trade live"
        onClose={() => setConfirmLive(null)}
        onConfirm={() => {
          const row = confirmLive;
          setConfirmLive(null);
          if (row) void act(`deployments/${row.id}`, 'PATCH', { mode: 'LIVE', confirmLive: true });
        }}
      />
    </Screen>
  );
}

const reasonTone = (reason?: string): BadgeTone =>
  (reason === 'TARGET' || reason === 'TRAILING_STOP' ? 'good' : reason === 'STOP_LOSS' ? 'bad' : 'neutral');

type Tab = 'live' | 'strategies' | 'history' | 'backtest';

/** "2 lots × 65 = 130"; before the entry the lot size is not known yet. */
const lotsText = (t: IndiaTrade) => {
  const lots = `${t.lots} ${t.lots === 1 ? 'lot' : 'lots'}`;
  return t.quantity && t.lots ? `${lots} × ${t.quantity / t.lots} = ${t.quantity}` : lots;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-22 → 22 Dec */
const expiryText = (expiry?: string) => (expiry ? `${expiry.slice(8, 10)} ${MONTHS[Number(expiry.slice(5, 7)) - 1] ?? ''}` : '');
const INDEX_COLORS: Record<string, string> = { NIFTY: '#7fb4ff', BANKNIFTY: '#c49bff', SENSEX: '#ffb36b' };

function IndexChip({ underlying }: { underlying: string }) {
  const styles = useThemedStyles(createStyles);
  const color = INDEX_COLORS[underlying] ?? '#7fb4ff';
  return <Text style={[styles.chipIx, { color, backgroundColor: alpha(color, 0.15) }]}>{underlying}</Text>;
}

/** Index and option, e.g. NIFTY · 25700 CE · 22 Dec. */
function OptionName({ trade: t }: { trade: Pick<IndiaTrade, 'side' | 'underlying' | 'strike' | 'expiry'> }) {
  const styles = useThemedStyles(createStyles);
  const ce = t.side === 'BUY';
  return (
    <View style={styles.inline}>
      <IndexChip underlying={t.underlying} />
      <Text style={[styles.chipOpt, ce ? styles.chipCe : styles.chipPe]}>{t.strike ? `${t.strike} ` : ''}{ce ? 'CE' : 'PE'}</Text>
      {t.expiry ? <Text style={styles.quiet}>{expiryText(t.expiry)}</Text> : null}
    </View>
  );
}

function BarStat({ label, value, sub, style }: { label: string; value: string; sub?: string; style?: object | null }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.barStat}>
      <Text style={styles.barLabel}>{label}</Text>
      <Text style={[styles.barValue, style]} numberOfLines={1}>{value}{sub ? <Text style={styles.quiet}> {sub}</Text> : null}</Text>
    </View>
  );
}

function Chips<T extends string | number>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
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
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.chip, selected && styles.chipOn]}
              onPress={() => onChange(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Live trading: today's result and the safety limits. */
function LiveLimits({ data, busy, act }: SectionProps) {
  const styles = useThemedStyles(createStyles);
  const live = data.live!;
  const [lots, setLots] = useState(String(live.maxLots));
  const [loss, setLoss] = useState(String(live.maxDailyLoss));
  const lotsOk = Number.isInteger(Number(lots)) && Number(lots) >= 1 && Number(lots) <= 50;
  const lossOk = Number.isFinite(Number(loss)) && Number(loss) >= 500 && Number(loss) <= 1_000_000;
  const changed = Number(lots) !== live.maxLots || Number(loss) !== live.maxDailyLoss;
  const pnlStyle = live.todayPnl > 0 ? styles.profit : live.todayPnl < 0 ? styles.loss : null;

  return (
    <Card>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Live trading</Text>
        {live.haltedToday ? <Badge label="Stopped today" tone="bad" /> : <Badge label={live.allowed ? 'Allowed' : 'Not open'} tone={live.allowed ? 'good' : 'neutral'} />}
      </View>
      <Text style={styles.muted}>
        Today: <Text style={pnlStyle}>{rupees(live.todayPnl)}</Text> · {live.todayTrades} live {live.todayTrades === 1 ? 'trade' : 'trades'}
      </Text>
      <View style={styles.actions}>
        <View style={styles.fieldHalf}>
          <Text style={styles.muted}>Max lots a trade</Text>
          <TextInput accessibilityLabel="Max lots a trade" style={styles.input} keyboardType="number-pad" value={lots} onChangeText={setLots} />
        </View>
        <View style={styles.fieldHalf}>
          <Text style={styles.muted}>Daily loss limit (₹)</Text>
          <TextInput accessibilityLabel="Daily loss limit" style={styles.input} keyboardType="number-pad" value={loss} onChangeText={setLoss} />
        </View>
      </View>
      {!lotsOk || !lossOk ? <Text style={styles.loss}>Lots 1–50, daily loss ₹500 to ₹10,00,000.</Text> : null}
      <PrimaryButton
        label="Save limits"
        disabled={busy || !lotsOk || !lossOk || !changed}
        onPress={() => void act('account/live', 'PATCH', { maxLots: Number(lots), maxDailyLoss: Number(loss) })}
      />
      <Text style={styles.muted}>
        At the daily loss limit live trades are sold and no new live trade is bought until tomorrow. Orders go out only from a server whose static IP is whitelisted in your broker account.
      </Text>
    </Card>
  );
}

function AddStrategy({ data, busy, addMany }: SectionProps & { addMany: AddMany }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { strategies, underlyings, timeframes } = data.options;
  const [picked, setPicked] = useState(() => initialStrategies(strategies, timeframes));
  const [picks, setPicks] = useState(() => initialPicks(underlyings));
  const [visible, setVisible] = useState(false);
  const [trail, setTrail] = useState(TRAIL_OFF);
  const [slTrail, setSlTrail] = useState(false);
  const [targetR, setTargetR] = useState(0);
  const [alerts, setAlerts] = useState(false);

  if (!visible) return <PrimaryButton label="Add strategy" onPress={() => setVisible(true)} />;

  async function add() {
    const added = await addMany(combos(strategies, picked, underlyings, picks), { ...trailSettings(trail), ...(slTrail ? { slTrail: true } : {}) }, targetR, alerts);
    if (added) setVisible(false);
  }

  return (
    <Card>
      <Text style={styles.cardTitle}>Add strategy</Text>
      <IndiaStrategyPicker strategies={strategies} timeframes={timeframes} value={picked} onChange={setPicked} />
      <IndiaIndexPicker
        underlyings={underlyings} value={picks} onChange={setPicks} withLots stops={{ targetR }} {...pickerNotes(strategies, picked)}
      />
      <TargetField value={targetR} onChange={setTargetR} />
      {strategies.some((s) => s.fixedTarget && picked[s.id]?.on) ? <Text style={styles.muted}>India Fusion AI keeps its own SL and target.</Text> : null}
      <SlTrailField
        value={slTrail} onChange={setSlTrail} minLot="1 lot"
        note="With one target, TP1 is halfway to it; without a target it is 1:1. Opening Range Retest always does this."
      />
      <IndiaTrailFields value={trail} onChange={setTrail} />
      <TelegramOnly>
        <View style={styles.row}>
          <View style={styles.flexText}>
            <Text style={styles.text}>Also send Telegram alerts</Text>
            <Text style={styles.muted}>Same strategies, indices, lots and SL buffer, to your default group on India Index Strategies.</Text>
          </View>
          <Switch
            accessibilityLabel="Also send Telegram alerts" value={alerts} onValueChange={setAlerts}
            trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={alerts ? colors.accent : colors.muted}
          />
        </View>
      </TelegramOnly>
      <View style={styles.actions}>
        <PrimaryButton fill label="Cancel" variant="ghost" disabled={busy} onPress={() => setVisible(false)} />
        <PrimaryButton
          fill label={alerts ? 'Add + alerts' : 'Add'} disabled={busy || !picksValid(picked, underlyings, picks) || !trailValid(trail)}
          onPress={() => void add()}
        />
      </View>
    </Card>
  );
}

function BrokerCard({ data, busy, act, login }: SectionProps & {
  login: (brokerId: string, clientId: string) => Promise<void>;
}) {
  const styles = useThemedStyles(createStyles);
  const { account } = data;
  const { brokers } = data.options;
  /** The brokers the owner offers. One turned off stays listed only for the account already connected to it. */
  const offered = brokers.filter((b) => b.enabled !== false);
  const accountBroker = brokers.find((b) => b.id === account?.brokerId);
  const [editing, setEditing] = useState(false);
  const [brokerId, setBrokerId] = useState(
    offered.some((b) => b.id === account?.brokerId) ? account!.brokerId : offered[0]?.id ?? '',
  );
  const [clientId, setClientId] = useState(account?.clientId ?? '');
  const [accessToken, setAccessToken] = useState('');
  const expired = account ? new Date(account.tokenExpiresAt).getTime() <= Date.now() : false;
  /** Live prices come from the login, so nothing works without it. */
  const needsLogin = brokers.find((b) => b.id === account?.brokerId)?.needsLogin ?? true;
  const mustLogIn = expired && needsLogin;
  const showForm = !account || mustLogIn || editing;
  const broker = offered.find((b) => b.id === brokerId);
  /** Zerodha and Angel One work only with their login page; Dhan also takes a pasted token. */
  const canPaste = Boolean(broker?.tokenSteps);

  async function connect() {
    const connected = await act('account', 'POST', {
      brokerId, clientId: clientId.trim(), accessToken: accessToken.trim(),
    });
    if (connected) {
      setAccessToken('');
      setEditing(false);
    }
  }

  return (
    <Card>
      {account ? (
        <>
          <Text style={styles.cardTitle}>
            {brokers.find((b) => b.id === account.brokerId)?.name ?? account.brokerId} · {account.clientId}
          </Text>
          <Text style={mustLogIn ? styles.loss : styles.text}>
            {mustLogIn ? (accountBroker?.login ? 'Login has expired. Log in again.' : 'Token has expired. Paste a new one.')
              : expired ? 'Login has ended. Paper trading goes on; log in again for live trades.' : `Token valid until ${istTime(account.tokenExpiresAt)}`}
          </Text>
          {account.lastError ? <Text style={styles.loss}>{account.lastError}</Text> : null}
          {accountBroker?.enabled === false ? (
            <Hint>{accountBroker.name} is no longer offered. It keeps working until you disconnect it.</Hint>
          ) : null}
        </>
      ) : (
        <Text style={styles.muted}>
          {offered.length ? `Connect your ${offered.map((b) => b.name).join(' / ')} account.` : 'No broker is offered right now.'}
        </Text>
      )}
      {showForm && offered.length ? (
        <>
          <Chips label="Broker" value={brokerId} onChange={setBrokerId} options={offered.map((b) => ({ value: b.id, label: b.name }))} />
          {canPaste || broker?.login === 'client' ? (
            <View style={styles.field}>
              <Text style={styles.muted}>Client ID</Text>
              <TextInput
                accessibilityLabel="Client ID" style={styles.input} autoCapitalize="none" autoCorrect={false}
                autoComplete="off" importantForAutofill="no"
                value={clientId} onChangeText={setClientId}
              />
            </View>
          ) : null}
          {broker?.login ? (
            <>
              <PrimaryButton
                label={`Login with ${broker.name}`}
                disabled={busy || (broker.login === 'client' && !clientId.trim())}
                onPress={() => void login(brokerId, clientId.trim())}
              />
              <Hint>Opens {broker.name}&apos;s own page. Your mobile number, OTP and PIN are never seen by this app.</Hint>
            </>
          ) : null}
          {canPaste ? (
            <>
              <View style={styles.field}>
                <Text style={styles.muted}>{broker?.login ? 'Or paste an access token' : 'Access token'}</Text>
                <TextInput
                  accessibilityLabel="Access token" style={styles.input} secureTextEntry autoCapitalize="none"
                  autoComplete="off" importantForAutofill="no" textContentType="none"
                  autoCorrect={false} value={accessToken} onChangeText={setAccessToken}
                />
              </View>
              <PrimaryButton
                label="Connect" loading={busy} disabled={!clientId.trim() || !accessToken.trim()}
                onPress={() => void connect()}
              />
            </>
          ) : null}
          {!canPaste && !broker?.login ? <Hint>Login with {broker?.name} is not set up yet. Try again later.</Hint> : null}
          {broker?.tokenSteps ? (
            <View style={styles.field}>
              <Text style={styles.text}>How to get the {broker.name} access token</Text>
              {broker.tokenSteps.map((step, i) => <Hint key={step}>{`${i + 1}. ${step}`}</Hint>)}
            </View>
          ) : null}
        </>
      ) : null}
      {account ? (
        <View style={styles.actions}>
          {!mustLogIn ? (
            <PrimaryButton
              fill label={editing ? 'Cancel' : accountBroker?.tokenSteps ? 'Change token' : 'Log in again'} variant="ghost" disabled={busy}
              onPress={() => setEditing(!editing)}
            />
          ) : null}
          <PrimaryButton fill label="Disconnect" variant="ghost" disabled={busy} onPress={() => void act('account', 'DELETE')} />
        </View>
      ) : null}
    </Card>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    spinner: { marginVertical: 16 },
    bar: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    barTitle: { color: colors.text, fontSize: 18, fontWeight: '800', flexShrink: 1 },
    barStats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
    barStat: { width: '50%', gap: 1 },
    barLabel: { color: colors.quiet, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
    barValue: { color: colors.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
    stopBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: alpha(colors.danger, 0.5) },
    stopText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    tab: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 4 },
    tabOn: { backgroundColor: colors.accentDim },
    tabText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    tabTextOn: { color: colors.accent },
    inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    liveBtn: { borderColor: colors.danger, backgroundColor: alpha(colors.danger, 0.1) },
    liveText: { color: colors.danger },
    chipIx: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
    chipOpt: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
    chipCe: { color: colors.accent, backgroundColor: alpha(colors.accent, 0.15) },
    chipPe: { color: colors.danger, backgroundColor: alpha(colors.danger, 0.15) },
    pnl: { color: colors.text, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
    waitText: { color: '#e7b66c', fontSize: 14 },
    lots: { color: colors.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
    quiet: { color: colors.quiet, fontSize: 11 },
    num: { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
    smallBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
    smallBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    disabled: { opacity: 0.5 },
    remove: { color: colors.danger, fontSize: 12, fontWeight: '600' },
    on: { color: colors.accent, fontSize: 12, fontWeight: '600' },
    hist: { gap: 6, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    flex: { flex: 1, gap: 3 },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    upsell: { gap: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: alpha('#e7b66c', 0.45), backgroundColor: alpha('#e7b66c', 0.08) },
    trade: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderLeftWidth: 4, borderColor: colors.line, backgroundColor: colors.panel },
    tradeUp: { borderLeftColor: colors.accent },
    tradeDown: { borderLeftColor: colors.danger },
    tradeWait: { borderLeftColor: '#e7b66c' },
    strat: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    stratOn: { borderColor: alpha(colors.accent, 0.5) },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    text: { color: colors.text, fontSize: 13, lineHeight: 19 },
    muted: { color: colors.muted, fontSize: 12 },
    profit: { color: colors.accent },
    loss: { color: colors.danger },
    actions: { flexDirection: 'row', gap: 10 },
    flexText: { flex: 1, gap: 4 },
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
