import * as Linking from 'expo-linking';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { IndiaBacktest } from '@/components/IndiaBacktest';
import { IndiaTrailFields, TRAIL_OFF, trailSettings, trailValid } from '@/components/IndiaTrailFields';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, StatusPill, Title } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useIndiaStrategyForm } from '@/hooks/useIndiaStrategyForm';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import {
  exitLabel, indiaFetch, istTime, openPnl, rupees, trailText,
  type IndiaOverview, type IndiaTrade,
} from '@/lib/india-auto-trade';

const REFRESH_MS = 3_000;

type Act = (path: string, method: string, body?: unknown) => Promise<boolean>;
type SectionProps = { data: IndiaOverview; busy: boolean; act: Act };

/** Android reports the broker's return both as a link and as the browser result. Each id is used once. */
const usedTokenIds = new Set<string>();

export default function IndiaAutoTradeScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [data, setData] = useState<IndiaOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);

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

  async function finishLogin(tokenId: unknown) {
    if (typeof tokenId !== 'string' || !tokenId || usedTokenIds.has(tokenId)) return;
    usedTokenIds.add(tokenId);
    await act('account/login/finish', 'POST', { tokenId });
  }

  /** Opens the broker's own login page (mobile number, OTP). This app never sees what is entered there. */
  async function login(brokerId: string, clientId: string) {
    if (!token) return;
    setBusy(true);
    setActionError('');
    try {
      const { url } = await indiaFetch<{ url: string }>('account/login', token, 'POST', { brokerId, clientId });
      const result = await WebBrowser.openAuthSessionAsync(url, Linking.createURL('india-auto-trade'));
      if (result.type === 'success') await finishLogin(Linking.parse(result.url).queryParams?.tokenId);
      else await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Broker login failed.');
    } finally {
      setBusy(false);
    }
  }

  const { tokenId: returnedTokenId } = useLocalSearchParams<{ tokenId?: string }>();
  useEffect(() => {
    if (token) void finishLogin(returnedTokenId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, returnedTokenId]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const strategyName = (id: string) => data?.options.strategies.find((s) => s.id === id)?.name ?? id;
  const tone = (value: number) => (value > 0 ? styles.profit : value < 0 ? styles.loss : null);
  const open = data?.active.filter((t) => t.status === 'OPEN') ?? [];
  const waiting = data?.active.filter((t) => t.status === 'WAITING') ?? [];
  const floating = open.reduce((sum, t) => sum + openPnl(t), 0);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      <Eyebrow>Paper trading · no real orders</Eyebrow>
      <Title>India auto trade</Title>
      <Hint>
        The setup is found on the index chart. At the index entry, the at-the-money option is bought: CE for buy, PE for
        sell. Stop loss and target are index levels. Open trades are closed at 3:15 PM.
      </Hint>

      {loadError ? <Text style={styles.loss}>{loadError}{data ? ' Showing the last known data.' : ''}</Text> : null}
      {actionError ? <Text style={styles.loss} accessibilityLiveRegion="polite">{actionError}</Text> : null}
      {!data && !loadError ? <ActivityIndicator style={styles.spinner} /> : null}

      {data && !data.engineRunning ? (
        <Text style={styles.loss}>
          The trading engine is not running. No setup is checked and open trades are not closed until it is started.
        </Text>
      ) : null}
      {data && !data.planAllowed ? (
        <Card>
          <Text style={styles.text}>
            Your plan does not include India auto trade, so nothing new is traded. Open trades are still managed.
          </Text>
          <PrimaryButton
            label="Open Billing"
            variant="ghost"
            onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: 'india_auto_trade' } })}
          />
        </Card>
      ) : null}

      {data ? (
        <>
          <Card>
            <View style={styles.stats}>
              <Stat label="Open P&L" value={rupees(floating)} valueStyle={tone(floating)} />
              <Stat label="Closed P&L" value={rupees(data.totals.pnl)} valueStyle={tone(data.totals.pnl)} />
              <Stat label="Closed trades" value={String(data.totals.trades)} />
              <Stat label="Wins" value={String(data.totals.wins)} />
            </View>
            <Hint>P&L is before brokerage and taxes.</Hint>
            <PrimaryButton label="Stop everything" variant="danger" disabled={busy} onPress={() => setConfirmStop(true)} />
          </Card>

          <Text style={styles.section}>Open trades</Text>
          {open.length === 0 ? <Hint>No open trades.</Hint> : null}
          {open.map((t) => (
            <Card key={t._id}>
              <View style={styles.row}>
                <Text style={styles.cardTitle}>{t.optionSymbol}</Text>
                <Text style={[styles.cardTitle, tone(openPnl(t))]}>{rupees(openPnl(t))}</Text>
              </View>
              <Text style={styles.text}>Qty {t.quantity} · bought at {t.entryPrice} · now {t.lastPrice}</Text>
              <TradeLevels trade={t} name={strategyName(t.strategyId)} />
              <PrimaryButton
                label={t.exitRequested ? 'Closing…' : 'Close'}
                variant="ghost"
                disabled={busy || t.exitRequested}
                onPress={() => void act(`trades/${t._id}/close`, 'POST')}
              />
            </Card>
          ))}

          {waiting.length > 0 ? <Text style={styles.section}>Waiting for entry</Text> : null}
          {waiting.map((t) => (
            <Card key={t._id}>
              <Text style={styles.cardTitle}>{t.underlying} · will buy {t.side === 'BUY' ? 'CE' : 'PE'}</Text>
              <TradeLevels trade={t} name={strategyName(t.strategyId)} />
            </Card>
          ))}

          <Text style={styles.section}>Strategies</Text>
          {data.deployments.length === 0 ? <Hint>No strategy added yet.</Hint> : null}
          {data.deployments.map((row) => (
            <Card key={row._id}>
              <View style={styles.row}>
                <Text style={styles.cardTitle}>{strategyName(row.strategyId)}</Text>
                <StatusPill on={row.enabled} />
              </View>
              <Text style={styles.text}>
                {row.underlying} · {row.timeframe} min · {row.lots} {row.lots === 1 ? 'lot' : 'lots'} · SL buffer {row.slBufferPoints} pts
              </Text>
              {row.trailDistanceR === undefined ? null : <Text style={styles.muted}>SL trail {trailText(row)}</Text>}
              <Text style={styles.text}>
                Trades {row.stats.trades} · wins {row.stats.wins} ·{' '}
                <Text style={tone(row.stats.pnl)}>{rupees(row.stats.pnl)}</Text>
              </Text>
              {row.enabled && row.lastError ? <Text style={styles.loss}>{row.lastError}</Text> : null}
              <View style={styles.actions}>
                <PrimaryButton
                  fill
                  label={row.enabled ? 'Stop' : 'Start'}
                  variant={row.enabled ? 'ghost' : 'mint'}
                  disabled={busy || (!row.enabled && (!data.account || !data.planAllowed))}
                  onPress={() => void act(`deployments/${row._id}`, 'PATCH', { enabled: !row.enabled })}
                />
                {!row.enabled ? (
                  <PrimaryButton
                    fill label="Remove" variant="ghost" disabled={busy}
                    onPress={() => void act(`deployments/${row._id}`, 'DELETE')}
                  />
                ) : null}
              </View>
              {!row.enabled && !data.account ? <Hint>Connect a broker to start.</Hint> : null}
            </Card>
          ))}
          <AddStrategy data={data} busy={busy} act={act} />

          <Text style={styles.section}>Broker</Text>
          <BrokerCard data={data} busy={busy} act={act} login={login} />

          <Text style={styles.section}>Backtest</Text>
          {token ? <IndiaBacktest data={data} token={token} /> : null}

          <Text style={styles.section}>Closed trades (last 100)</Text>
          {data.history.length === 0 ? <Hint>No closed trades yet.</Hint> : null}
          {data.history.map((t) => (
            <Card key={t._id}>
              <View style={styles.row}>
                <Text style={styles.cardTitle}>{t.optionSymbol}</Text>
                <Text style={[styles.cardTitle, tone(t.pnl ?? 0)]}>{t.pnl === undefined ? '—' : rupees(t.pnl)}</Text>
              </View>
              <Text style={styles.text}>
                {exitLabel(t.exitReason, t.target1Done)} · qty {t.quantity} · {t.entryPrice} →{' '}
                {t.target1Done ? `${t.target1Price} / ` : ''}{t.exitPrice ?? '—'}
              </Text>
              <Text style={styles.muted}>
                Index SL {t.spotStop} · TP {t.spotTarget1 === undefined ? '' : `${t.spotTarget1} / `}{t.spotTarget}
              </Text>
              <Text style={styles.muted}>
                {strategyName(t.strategyId)} {t.timeframe}m · {istTime(t.entryAt)} to {istTime(t.exitAt)}
              </Text>
            </Card>
          ))}
        </>
      ) : null}

      <ConfirmActionModal
        visible={confirmStop}
        title="Stop everything?"
        message="All strategies stop, waiting setups are cancelled and open paper trades are sold at the next price."
        confirmLabel="Stop all"
        onClose={() => setConfirmStop(false)}
        onConfirm={() => {
          setConfirmStop(false);
          void act('stop-all', 'POST');
        }}
      />
    </Screen>
  );
}

function Stat({ label, value, valueStyle }: { label: string; value: string; valueStyle?: object | null }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.stat}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={[styles.statValue, valueStyle]}>{value}</Text>
    </View>
  );
}

function TradeLevels({ trade, name }: { trade: IndiaTrade; name: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <>
      <Text style={styles.text}>
        Index entry {trade.spotEntry} · SL {trade.trailStop !== undefined ? `${trade.trailStop} (trailing)` : trade.target1Done ? `${trade.spotEntry} (breakeven)` : trade.spotStop} ·{' '}
        {trade.spotTarget1 === undefined ? `target ${trade.spotTarget}` : `TP1 ${trade.spotTarget1} · TP2 ${trade.spotTarget}`}
      </Text>
      {trade.target1Done ? (
        <Text style={styles.profit}>TP1 hit: {trade.target1Quantity} sold at {trade.target1Price}</Text>
      ) : null}
      {trade.trailDistanceR === undefined ? null : <Text style={styles.muted}>SL trail {trailText(trade)}</Text>}
      <Text style={styles.muted}>{name} · {trade.underlying} {trade.timeframe}m</Text>
    </>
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

function AddStrategy({ data, busy, act }: SectionProps) {
  const styles = useThemedStyles(createStyles);
  const { strategies, underlyings } = data.options;
  const {
    strategyId, setStrategyId, timeframe, setTimeframe, timeframes, lots, setLots, lotsLabel, note, buffer, setBuffer, valid,
  } = useIndiaStrategyForm(data.options);
  const [underlying, setUnderlying] = useState(underlyings[0] ?? '');
  const [visible, setVisible] = useState(false);
  const [trail, setTrail] = useState(TRAIL_OFF);

  if (!visible) return <PrimaryButton label="Add strategy" onPress={() => setVisible(true)} />;

  async function add() {
    const added = await act('deployments', 'POST', {
      strategyId, underlying, timeframe, lots: Number(lots), slBufferPoints: Number(buffer), ...trailSettings(trail),
    });
    if (added) setVisible(false);
  }

  return (
    <Card>
      <Text style={styles.cardTitle}>Add strategy</Text>
      <Chips
        label="Strategy"
        value={strategyId}
        onChange={setStrategyId}
        options={strategies.map((s) => ({
          value: s.id,
          label: `${s.name}${s.side === 'BUY' ? ' (CE)' : s.side === 'SELL' ? ' (PE)' : ''}`,
        }))}
      />
      <Chips label="Index" value={underlying} onChange={setUnderlying} options={underlyings.map((u) => ({ value: u, label: u }))} />
      {note ? <Text style={styles.muted}>{note}</Text> : null}
      <Chips label="Timeframe" value={timeframe} onChange={setTimeframe} options={timeframes.map((t) => ({ value: t, label: `${t} min` }))} />
      <View style={styles.actions}>
        <View style={styles.fieldHalf}>
          <Text style={styles.muted}>{lotsLabel}</Text>
          <TextInput accessibilityLabel={lotsLabel} style={styles.input} keyboardType="number-pad" value={lots} onChangeText={setLots} />
        </View>
        <View style={styles.fieldHalf}>
          <Text style={styles.muted}>SL buffer (index points)</Text>
          <TextInput
            accessibilityLabel="SL buffer in index points" style={styles.input} keyboardType="decimal-pad"
            value={buffer} onChangeText={setBuffer}
          />
        </View>
      </View>
      <IndiaTrailFields value={trail} onChange={setTrail} />
      <View style={styles.actions}>
        <PrimaryButton fill label="Cancel" variant="ghost" disabled={busy} onPress={() => setVisible(false)} />
        <PrimaryButton fill label="Add" disabled={busy || !valid || !trailValid(trail)} onPress={() => void add()} />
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
  const [editing, setEditing] = useState(false);
  const [brokerId, setBrokerId] = useState(account?.brokerId ?? brokers[0]?.id ?? '');
  const [clientId, setClientId] = useState(account?.clientId ?? '');
  const [accessToken, setAccessToken] = useState('');
  const expired = account ? new Date(account.tokenExpiresAt).getTime() <= Date.now() : false;
  /** Live prices come from the login, so nothing works without it. */
  const needsLogin = brokers.find((b) => b.id === account?.brokerId)?.needsLogin ?? true;
  const mustLogIn = expired && needsLogin;
  const showForm = !account || mustLogIn || editing;
  const broker = brokers.find((b) => b.id === brokerId);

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
            {mustLogIn ? 'Token has expired. Paste a new one.' : expired ? 'Login has ended. Paper trading goes on without it.' : `Token valid until ${istTime(account.tokenExpiresAt)}`}
          </Text>
          {account.lastError ? <Text style={styles.loss}>{account.lastError}</Text> : null}
        </>
      ) : null}
      {showForm ? (
        <>
          <Chips label="Broker" value={brokerId} onChange={setBrokerId} options={brokers.map((b) => ({ value: b.id, label: b.name }))} />
          <View style={styles.field}>
            <Text style={styles.muted}>Client ID</Text>
            <TextInput
              accessibilityLabel="Client ID" style={styles.input} autoCapitalize="none" autoCorrect={false}
              autoComplete="off" importantForAutofill="no"
              value={clientId} onChangeText={setClientId}
            />
          </View>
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
          {!expired ? (
            <PrimaryButton
              fill label={editing ? 'Cancel' : 'Change token'} variant="ghost" disabled={busy}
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
    section: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 8 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    text: { color: colors.text, fontSize: 13, lineHeight: 19 },
    muted: { color: colors.muted, fontSize: 12 },
    profit: { color: colors.accent },
    loss: { color: colors.danger },
    stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
    stat: { width: '50%', gap: 2 },
    statValue: { color: colors.text, fontSize: 17, fontWeight: '700' },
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
