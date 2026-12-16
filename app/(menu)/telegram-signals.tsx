import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { TipLabel } from '@/components/InfoTip';
import { LossGuardFields } from '@/components/LossGuardFields';
import { ProfitProtectFields } from '@/components/ProfitProtectFields';
import { ReentrySlBySymbol } from '@/components/ReentrySlBySymbol';
import {
  EMPTY_LOSS_GUARD_FORM,
  formToPayload,
  reentrySlToForm,
  settingsToForm,
  type ProfitProtectForm,
  type ProfitProtectSettings,
} from '@/lib/profit-protect-types';

function profitProtectForm(saved?: ProfitProtectSettings): ProfitProtectForm {
  return { ...settingsToForm(saved ?? {}), reEntrySlBySymbol: reentrySlToForm(saved?.reEntrySlBySymbol) };
}

function normalizeGroups(payload: unknown): GroupRow[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .map((row): GroupRow | null => {
      if (!row || typeof row !== 'object') return null;
      const o = row as Record<string, unknown>;
      const rawId = o.chatId ?? o.chat_id;
      const chatId =
        rawId !== undefined && rawId !== null && rawId !== '' ? String(rawId).trim() : '';
      if (!chatId) return null;
      return {
        chatId,
        title: String(o.title ?? chatId),
        enabled: Boolean(o.enabled),
        isOwnGroup: Boolean(o.isOwnGroup),
      };
    })
    .filter((row): row is GroupRow => row !== null);
}

function parseDiscoverPayload(payload: unknown): { discovered: number; groups: GroupRow[] } {
  if (Array.isArray(payload)) {
    const groups = normalizeGroups(payload);
    return { discovered: groups.length, groups };
  }
  if (payload && typeof payload === 'object') {
    const body = payload as Record<string, unknown>;
    const groups = normalizeGroups(body.groups ?? body.data);
    const discovered =
      typeof body.discovered === 'number' && Number.isFinite(body.discovered)
        ? body.discovered
        : groups.length;
    return { discovered, groups };
  }
  return { discovered: 0, groups: [] };
}

type SmartOrderSettings = {
  enabled?: boolean;
  volume?: number;
  stopLossPoints?: number;
  takeProfitPoints?: number;
};

type AutoTradeAccountRow = {
  accountId: string;
  volume: number;
  /** Not sent = the API keeps what is saved. */
  profitProtect?: ProfitProtectSettings;
  smartOrder?: SmartOrderSettings;
};

type SmartOrder = { accountId: string; volume: number; stopLossPoints: number; takeProfitPoints: number };

type SmartOrderAccountForm = {
  enabled: boolean;
  volume: string;
  stopLossPoints: string;
  takeProfitPoints: string;
};

const DEFAULT_SMART_ORDER: SmartOrderAccountForm = {
  enabled: false,
  volume: '0.01',
  stopLossPoints: '',
  takeProfitPoints: '',
};

type ConnectionStatus = {
  status: string;
  phoneNumberMasked?: string;
  notifyLiveSignals?: boolean;
  forwardMessagesEnabled?: boolean;
  forwardMessagesToChatId?: string;
  forwardMessagesToTitle?: string;
  enabledGroups?: number;
  autoTradeEnabled?: boolean;
  autoTradeAccounts?: AutoTradeAccountRow[];
  smartOrderEnabled?: boolean;
  smartOrders?: SmartOrder[];
  autoTradeAccountId?: string;
  autoTradeVolume?: number;
  autoTradeEntryTolerancePoints?: number;
  autoTradeTrailSlEnabled?: boolean;
  autoTradeTrailStartPoints?: number;
  autoTradeTrailSlUpsidePoints?: number;
  autoTradeTrailSlDownsidePoints?: number;
};

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};

function mergeAutoTradeFromStatus(st: ConnectionStatus | null): {
  picked: Record<string, boolean>;
  volumes: Record<string, string>;
  defaultVolume: string;
  entryTol: string;
} {
  const configured = st?.autoTradeAccounts?.length
    ? st.autoTradeAccounts
    : st?.autoTradeAccountId
      ? [{ accountId: st.autoTradeAccountId, volume: st.autoTradeVolume ?? 0.01 }]
      : [];
  const picked: Record<string, boolean> = {};
  const volumes: Record<string, string> = {};
  for (const row of configured) {
    picked[row.accountId] = true;
    volumes[row.accountId] = String(row.volume);
  }
  return {
    picked,
    volumes,
    defaultVolume: String(configured[0]?.volume ?? 0.01),
    entryTol: String(st?.autoTradeEntryTolerancePoints ?? 3),
  };
}

type GroupRow = { chatId: string; title: string; enabled: boolean; isOwnGroup?: boolean };
type SignalRow = {
  id: string;
  status: string;
  signal: { symbol: string; direction: string; stopLoss: number | null };
  ingestKind: string;
};

export default function TelegramSignalsScreen() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [brokerAccounts, setBrokerAccounts] = useState<BrokerAccount[]>([]);
  const [pickedAccounts, setPickedAccounts] = useState<Record<string, boolean>>({});
  const [volumesByAccount, setVolumesByAccount] = useState<Record<string, string>>({});
  const [defaultVolume, setDefaultVolume] = useState('0.01');
  const [smartOrderByAccount, setSmartOrderByAccount] = useState<Record<string, SmartOrderAccountForm>>({});
  const smartInitialized = useRef(false);
  const [protectByAccount, setProtectByAccount] = useState<Record<string, ProfitProtectForm>>({});
  /** Unsaved protection edits: the 30 s refresh must not replace the trade form. */
  const protectEdited = useRef(false);
  const [entryTol, setEntryTol] = useState('3');
  const [trailEnabled, setTrailEnabled] = useState(false);
  const [trailStart, setTrailStart] = useState('20');
  const [trailUpside, setTrailUpside] = useState('5');
  const [trailDownside, setTrailDownside] = useState('5');

  const mt5Accounts = useMemo(
    () => brokerAccounts.filter((row) => row.platform === 'MT5'),
    [brokerAccounts],
  );

  const applyAutoTradeState = useCallback((st: ConnectionStatus | null) => {
    if (protectEdited.current) return;
    const merged = mergeAutoTradeFromStatus(st);
    setProtectByAccount(
      Object.fromEntries((st?.autoTradeAccounts ?? []).map((row) => [row.accountId, profitProtectForm(row.profitProtect)])),
    );
    setPickedAccounts(merged.picked);
    setVolumesByAccount((prev) => ({ ...prev, ...merged.volumes }));
    setDefaultVolume(merged.defaultVolume);
    setEntryTol(merged.entryTol);
    setTrailEnabled(Boolean(st?.autoTradeTrailSlEnabled));
    if (st && !smartInitialized.current) {
      const configured = st.autoTradeAccounts?.length
        ? st.autoTradeAccounts
        : st.autoTradeAccountId
          ? [{ accountId: st.autoTradeAccountId, volume: st.autoTradeVolume ?? 0.01 }]
          : [];
      const smartByAccount: Record<string, SmartOrderAccountForm> = {};
      for (const row of configured) {
        if (row.smartOrder) {
          smartByAccount[row.accountId] = {
            enabled: Boolean(row.smartOrder.enabled),
            volume:
              row.smartOrder.volume !== undefined
                ? String(row.smartOrder.volume)
                : String(row.volume ?? 0.01),
            stopLossPoints:
              row.smartOrder.stopLossPoints !== undefined ? String(row.smartOrder.stopLossPoints) : '',
            takeProfitPoints:
              row.smartOrder.takeProfitPoints !== undefined ? String(row.smartOrder.takeProfitPoints) : '',
          };
        }
      }
      for (const order of st.smartOrders ?? []) {
        if (!smartByAccount[order.accountId]) {
          smartByAccount[order.accountId] = {
            enabled: true,
            volume: String(order.volume),
            stopLossPoints: String(order.stopLossPoints),
            takeProfitPoints: String(order.takeProfitPoints),
          };
        }
      }
      setSmartOrderByAccount(smartByAccount);
      smartInitialized.current = true;
    }
    if (st?.autoTradeTrailStartPoints != null) setTrailStart(String(st.autoTradeTrailStartPoints));
    if (st?.autoTradeTrailSlUpsidePoints != null) setTrailUpside(String(st.autoTradeTrailSlUpsidePoints));
    if (st?.autoTradeTrailSlDownsidePoints != null) setTrailDownside(String(st.autoTradeTrailSlDownsidePoints));
  }, []);

  const reload = useCallback(async () => {
    if (!token) return;
    const [st, gr, sg] = await Promise.all([
      apiFetch<ConnectionStatus>('/telegram-group-signals/status', { token }),
      apiFetch<GroupRow[]>('/telegram-group-signals/groups', { token }),
      apiFetch<SignalRow[]>('/telegram-group-signals/signals?limit=80&today=true', { token }),
    ]);
    setStatus(st);
    applyAutoTradeState(st);
    setGroups(normalizeGroups(gr));
    setSignals(sg);
  }, [applyAutoTradeState, token]);

  function patchProtect(accountId: string, patch: Partial<ProfitProtectForm>) {
    protectEdited.current = true;
    setProtectByAccount((prev) => ({ ...prev, [accountId]: { ...(prev[accountId] ?? profitProtectForm()), ...patch } }));
  }

  function smartOrderPayloadForSave(
    form: SmartOrderAccountForm,
  ): SmartOrderSettings | undefined {
    if (!form.enabled) return { enabled: false };
    const volume = Number.parseFloat(form.volume);
    const stopLossPoints = Number.parseFloat(form.stopLossPoints);
    const takeProfitPoints = Number.parseFloat(form.takeProfitPoints);
    if (!Number.isFinite(volume) || volume < 0.01 || volume > 100) return undefined;
    if (!Number.isFinite(stopLossPoints) || stopLossPoints <= 0) return undefined;
    if (!Number.isFinite(takeProfitPoints) || takeProfitPoints <= 0) return undefined;
    return { enabled: true, volume, stopLossPoints, takeProfitPoints };
  }

  useEffect(() => {
    if (!token) return;
    void apiFetch<BrokerAccount[]>('/brokers/accounts', { token, skipLoader: true })
      .then(setBrokerAccounts)
      .catch(() => undefined);
  }, [token]);

  useEffect(() => {
    setVolumesByAccount((prev) => {
      const next = { ...prev };
      for (const account of mt5Accounts) {
        if (next[account.id] === undefined) next[account.id] = defaultVolume;
      }
      return next;
    });
  }, [defaultVolume, mt5Accounts]);

  function parseAccountVolume(accountId: string): number | undefined {
    const raw = (volumesByAccount[accountId] ?? defaultVolume).trim();
    const volume = Number.parseFloat(raw);
    if (!Number.isFinite(volume) || volume < 0.01) return undefined;
    return volume;
  }

  function buildAccountVolumes(): AutoTradeAccountRow[] | undefined {
    const rows: AutoTradeAccountRow[] = [];
    for (const account of mt5Accounts) {
      if (!pickedAccounts[account.id]) continue;
      const volume = parseAccountVolume(account.id);
      if (volume === undefined) return undefined;
      const smartForm = smartOrderByAccount[account.id] ?? DEFAULT_SMART_ORDER;
      let smartOrder: SmartOrderSettings;
      if (smartForm.enabled) {
        const parsed = smartOrderPayloadForSave(smartForm);
        if (parsed === undefined) return undefined;
        smartOrder = parsed;
      } else {
        smartOrder = { enabled: false };
      }
      rows.push({
        accountId: account.id,
        volume,
        ...(protectByAccount[account.id] ? { profitProtect: formToPayload(protectByAccount[account.id]!) } : {}),
        smartOrder,
      });
    }
    return rows;
  }

  async function saveAutoTrade(enabled: boolean) {
    const accountVolumes = buildAccountVolumes();
    if (enabled && (accountVolumes === undefined || accountVolumes.length === 0)) {
      setError(
        accountVolumes === undefined
          ? 'Each account needs lots ≥ 0.01; Smart Order rows need smart lots + SL/TP.'
          : 'Select at least one MT5 account.',
      );
      return;
    }
    const tol = Number.parseFloat(entryTol);
    const startPts = Number.parseFloat(trailStart);
    const upPts = Number.parseFloat(trailUpside);
    const downPts = Number.parseFloat(trailDownside);
    await apiFetch('/telegram-group-signals/settings/auto-trade', {
      token,
      method: 'PATCH',
      body: JSON.stringify({
        enabled,
        smartOrderEnabled: Boolean(accountVolumes?.some((row) => row.smartOrder?.enabled)),
        accountVolumes: accountVolumes ?? [],
        entryTolerancePoints: Number.isFinite(tol) ? tol : 3,
        trailSlEnabled: trailEnabled,
        trailStartPoints: Number.isFinite(startPts) ? startPts : 20,
        trailSlUpsidePoints: Number.isFinite(upPts) ? upPts : 5,
        trailSlDownsidePoints: Number.isFinite(downPts) ? downPts : 5,
        omitTakeProfit: trailEnabled,
      }),
    });
    protectEdited.current = false;
    setMessage(
      enabled
        ? `Auto-trade on ${accountVolumes?.length ?? 0} account(s).`
        : 'Auto-trade disabled.',
    );
  }

  useEffect(() => {
    void reload().catch((e) => setError(e instanceof Error ? e.message : 'Load failed'));
    const t = setInterval(() => void reload().catch(() => undefined), 30_000);
    return () => clearInterval(t);
  }, [reload]);

  async function run<T>(fn: () => Promise<T>) {
    setBusy(true);
    setError('');
    try {
      const out = await fn();
      await reload();
      return out;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
      throw e;
    } finally {
      setBusy(false);
    }
  }

  const connected = status?.status === 'connected';

  return (
    <Screen scroll>
      <View>
        <Eyebrow>INTRADAY ALERTS</Eyebrow>
        <Title>Telegram group signals</Title>
        <Hint>Connect Telegram, enable signal groups, optional per-account MT5 auto-trade.</Hint>
      </View>

      {message ? <Text style={[styles.ok, { color: colors.accent }]}>{message}</Text> : null}
      {error ? <Text style={[styles.err, { color: colors.danger }]}>{error}</Text> : null}

      <Card>
        <Text style={[styles.label, { color: colors.muted }]}>STATUS</Text>
        <Text style={[styles.metric, { color: colors.text }]}>{status?.status ?? '…'}</Text>
        {status?.phoneNumberMasked ? <Text style={[styles.sub, { color: colors.quiet }]}>{status.phoneNumberMasked}</Text> : null}
        {connected ? (
          <Text style={[styles.sub, { color: colors.muted }]}>{status?.enabledGroups ?? 0} group(s) listening</Text>
        ) : null}
        <PrimaryButton label={busy ? '…' : 'Refresh'} variant="ghost" onPress={() => void reload()} loading={busy} />
      </Card>

      {!connected ? (
        <Card>
          <Text style={[styles.label, { color: colors.muted }]}>CONNECT</Text>
          <TextInput
            style={[styles.input, { borderColor: colors.line, color: colors.text }]}
            placeholder="+919876543210"
            placeholderTextColor={colors.quiet}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <PrimaryButton
            label="Send OTP"
            onPress={() => void run(async () => {
              await apiFetch('/telegram-group-signals/connect/phone', {
                token,
                method: 'POST',
                body: JSON.stringify({ phoneNumber: phone.trim() }),
              });
              setMessage('OTP sent on Telegram.');
            })}
            loading={busy}
          />
          <TextInput
            style={[styles.input, { borderColor: colors.line, color: colors.text }]}
            placeholder="OTP code"
            placeholderTextColor={colors.quiet}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
          />
          <PrimaryButton
            label="Verify code"
            variant="ghost"
            onPress={() => void run(async () => {
              const result = await apiFetch<{ status?: string }>('/telegram-group-signals/connect/code', {
                token,
                method: 'POST',
                body: JSON.stringify({ code: code.trim() }),
              });
              setMessage(result.status === 'awaiting_password' ? 'Enter 2FA password.' : 'Connected.');
            })}
            loading={busy}
          />
          {status?.status === 'awaiting_password' ? (
            <>
              <TextInput
                style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                placeholder="2FA password"
                placeholderTextColor={colors.quiet}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              <PrimaryButton
                label="Verify password"
                variant="ghost"
                onPress={() => void run(async () => {
                  await apiFetch('/telegram-group-signals/connect/password', {
                    token,
                    method: 'POST',
                    body: JSON.stringify({ password }),
                  });
                  setMessage('Connected.');
                })}
                loading={busy}
              />
            </>
          ) : null}
        </Card>
      ) : (
        <>
          <Card>
            <Text style={[styles.label, { color: colors.muted }]}>GROUPS</Text>
            <PrimaryButton
              label="Load from Telegram"
              variant="ghost"
              onPress={() => void run(async () => {
                const payload = await apiFetch<unknown>('/telegram-group-signals/groups/discover', { token });
                let { discovered: count, groups: list } = parseDiscoverPayload(payload);
                if (list.length === 0) {
                  const saved = await apiFetch<unknown>('/telegram-group-signals/groups', { token });
                  list = normalizeGroups(saved);
                  count = Math.max(count, list.length);
                }
                setGroups(list);
                setMessage(
                  count > 0
                    ? `Loaded ${count} chat(s). Turn on the group or channel with trade signals.`
                    : 'No Telegram groups or channels found.',
                );
              })}
              loading={busy}
            />
            {groups.length === 0 ? (
              <Text style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>
                Tap Load from Telegram to sync your chats.
              </Text>
            ) : null}
            {groups.map((row) => (
              <View key={row.chatId} style={[styles.groupRow, { borderColor: colors.line }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{row.title}</Text>
                  <Text style={[styles.sub, { color: colors.quiet }]}>{row.chatId}</Text>
                </View>
                <Switch
                  value={row.enabled}
                  onValueChange={(enabled) => void run(async () => {
                    await apiFetch(`/telegram-group-signals/groups/${encodeURIComponent(row.chatId)}`, {
                      token,
                      method: 'PATCH',
                      body: JSON.stringify({ enabled }),
                    });
                  })}
                />
                <Pressable
                  onPress={() => void run(async () => {
                    const result = await apiFetch<{ processed?: number }>(
                      `/telegram-group-signals/groups/${encodeURIComponent(row.chatId)}/import-history`,
                      { token, method: 'POST', body: JSON.stringify({ limit: 60 }) },
                    );
                    setMessage(`History: ${result.processed ?? 0} signals.`);
                  })}
                >
                  <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>History</Text>
                </Pressable>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={[styles.label, { color: colors.muted }]}>MT5 AUTO-TRADE</Text>
            <Hint>Live signal → order on each checked account at that row's lots.</Hint>
            <View style={[styles.rowBetween, { marginTop: 10 }]}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Place orders</Text>
              <Switch
                value={Boolean(status?.autoTradeEnabled)}
                onValueChange={(enabled) => void run(() => saveAutoTrade(enabled))}
              />
            </View>
            {mt5Accounts.length === 0 ? (
              <Hint>Add MT5 accounts under Broker accounts in the menu.</Hint>
            ) : (
              <>
                <Text style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Default lots (new rows)</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                  value={defaultVolume}
                  onChangeText={setDefaultVolume}
                  keyboardType="decimal-pad"
                  placeholder="0.01"
                  placeholderTextColor={colors.quiet}
                />
                {mt5Accounts.map((account) => {
                  const picked = Boolean(pickedAccounts[account.id]);
                  const smart = smartOrderByAccount[account.id] ?? DEFAULT_SMART_ORDER;
                  const protect = protectByAccount[account.id] ?? profitProtectForm();
                  return (
                    <View key={account.id}>
                      <View style={[styles.autoAcctRow, { borderColor: colors.line }]}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }} numberOfLines={1}>
                            {brokerAccountLabel(account)}
                          </Text>
                          <Text style={[styles.sub, { color: colors.quiet }]}>{account.connectionStatus}</Text>
                        </View>
                        <Switch
                          value={picked}
                          onValueChange={(on) => setPickedAccounts((prev) => ({ ...prev, [account.id]: on }))}
                        />
                        <TextInput
                          style={[styles.lotsInput, { borderColor: colors.line, color: colors.text }]}
                          value={volumesByAccount[account.id] ?? defaultVolume}
                          onChangeText={(t) => setVolumesByAccount((prev) => ({ ...prev, [account.id]: t }))}
                          keyboardType="decimal-pad"
                          placeholder="Lots"
                          placeholderTextColor={colors.quiet}
                        />
                      </View>
                      {picked ? (
                        <View style={{ marginBottom: 10, paddingLeft: 4 }}>
                          <View style={styles.rowBetween}>
                            <TipLabel k="tgSmart" style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>Smart + signal orders</TipLabel>
                            <Switch
                              value={smart.enabled}
                              onValueChange={(on) =>
                                setSmartOrderByAccount((prev) => ({
                                  ...prev,
                                  [account.id]: { ...(prev[account.id] ?? DEFAULT_SMART_ORDER), enabled: on },
                                }))
                              }
                            />
                          </View>
                          {smart.enabled ? (
                            <>
                              <TipLabel k="tgSmartLevels" style={[styles.sub, { color: colors.quiet }]}>Smart lots</TipLabel>
                              <TextInput
                                style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                                value={smart.volume}
                                onChangeText={(t) =>
                                  setSmartOrderByAccount((prev) => ({
                                    ...prev,
                                    [account.id]: { ...(prev[account.id] ?? DEFAULT_SMART_ORDER), volume: t },
                                  }))
                                }
                                keyboardType="decimal-pad"
                                placeholder="0.01"
                                placeholderTextColor={colors.quiet}
                              />
                              <Text style={[styles.sub, { color: colors.quiet }]}>SL points</Text>
                              <TextInput
                                style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                                value={smart.stopLossPoints}
                                onChangeText={(t) =>
                                  setSmartOrderByAccount((prev) => ({
                                    ...prev,
                                    [account.id]: { ...(prev[account.id] ?? DEFAULT_SMART_ORDER), stopLossPoints: t },
                                  }))
                                }
                                keyboardType="decimal-pad"
                                placeholder="5"
                                placeholderTextColor={colors.quiet}
                              />
                              <Text style={[styles.sub, { color: colors.quiet }]}>TP points</Text>
                              <TextInput
                                style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                                value={smart.takeProfitPoints}
                                onChangeText={(t) =>
                                  setSmartOrderByAccount((prev) => ({
                                    ...prev,
                                    [account.id]: { ...(prev[account.id] ?? DEFAULT_SMART_ORDER), takeProfitPoints: t },
                                  }))
                                }
                                keyboardType="decimal-pad"
                                placeholder="10"
                                placeholderTextColor={colors.quiet}
                              />
                            </>
                          ) : null}
                          <View style={[styles.rowBetween, { marginTop: 8 }]}>
                            <TipLabel k="ppMain" style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>Profit protection</TipLabel>
                            <Switch
                              value={protect.enabled}
                              disabled={busy}
                              onValueChange={(enabled) => patchProtect(account.id, { enabled })}
                            />
                          </View>
                          {protect.enabled ? (
                            <ProfitProtectFields form={protect} onChange={(patch) => patchProtect(account.id, patch)} disabled={busy} />
                          ) : null}
                          <LossGuardFields
                            value={protect.lossGuard ?? EMPTY_LOSS_GUARD_FORM}
                            onChange={(lossGuard) => patchProtect(account.id, { lossGuard })}
                            disabled={busy}
                          />
                          {protect.enabled || protect.lossGuard?.enabled ? (
                            <ReentrySlBySymbol
                              rows={protect.reEntrySlBySymbol ?? []}
                              onChange={(reEntrySlBySymbol) => patchProtect(account.id, { reEntrySlBySymbol })}
                              disabled={busy}
                            />
                          ) : null}
                          <Hint>Protection changes apply after “Save trade settings” below.</Hint>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </>
            )}
            <TipLabel k="tgEntryTol" style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Entry tolerance (points)</TipLabel>
            <TextInput
              style={[styles.input, { borderColor: colors.line, color: colors.text }]}
              value={entryTol}
              onChangeText={setEntryTol}
              keyboardType="decimal-pad"
              placeholder="3"
              placeholderTextColor={colors.quiet}
            />
            <PrimaryButton
              label={trailEnabled ? 'SL trail: ON (tap to turn off)' : 'SL trail: OFF (tap to turn on)'}
              variant={trailEnabled ? 'mint' : 'ghost'}
              onPress={() =>
                void run(async () => {
                  const next = !trailEnabled;
                  const st = await apiFetch<ConnectionStatus>('/telegram-group-signals/settings/trail-sl', {
                    token,
                    method: 'PATCH',
                    body: JSON.stringify({ enabled: next }),
                  });
                  setStatus(st);
                  setTrailEnabled(next);
                  setMessage(
                    next
                      ? 'SL trail ON — push when SL moves.'
                      : 'SL trail OFF — signal SL + TP.',
                  );
                })
              }
              loading={busy}
            />
            {trailEnabled ? (
              <>
                <TipLabel k="tgTrailStart" style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Start after peak (pts)</TipLabel>
                <TextInput
                  style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                  value={trailStart}
                  onChangeText={setTrailStart}
                  keyboardType="decimal-pad"
                />
                <TipLabel k="tgTrailStep" style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Trail upside (BUY step)</TipLabel>
                <TextInput
                  style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                  value={trailUpside}
                  onChangeText={setTrailUpside}
                  keyboardType="decimal-pad"
                />
                <TipLabel k="tgTrailStep" style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Trail downside (SELL step)</TipLabel>
                <TextInput
                  style={[styles.input, { borderColor: colors.line, color: colors.text }]}
                  value={trailDownside}
                  onChangeText={setTrailDownside}
                  keyboardType="decimal-pad"
                />
              </>
            ) : null}
            <PrimaryButton
              label="Save trade settings"
              onPress={() => void run(() => saveAutoTrade(Boolean(status?.autoTradeEnabled)))}
              loading={busy}
            />
          </Card>

          <Card>
            <Text style={[styles.label, { color: colors.muted }]}>MESSAGE FORWARD</Text>
            <Hint>
              Your connected account reads messages, and the configured bot sends them without showing the original
              sender. The bot needs send access in the destination only. Protected content cannot be sent. Do not
              listen on the destination.
            </Hint>
            <View style={[styles.rowBetween, { marginTop: 10 }]}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Forward on</Text>
              <Switch
                value={Boolean(status?.forwardMessagesEnabled)}
                onValueChange={(enabled) =>
                  void run(async () => {
                    const dest = status?.forwardMessagesToChatId ?? '';
                    if (enabled && !dest) {
                      setError('Pick destination group first.');
                      return;
                    }
                    const st = await apiFetch<ConnectionStatus>('/telegram-group-signals/settings/message-forward', {
                      token,
                      method: 'PATCH',
                      body: JSON.stringify({
                        enabled,
                        destinationChatId: dest || undefined,
                        destinationTitle: status?.forwardMessagesToTitle,
                      }),
                    });
                    setStatus(st);
                    setMessage(enabled ? 'Message forward on.' : 'Message forward off.');
                  })
                }
              />
            </View>
            {groups.length > 0 ? (
              <>
                <Text style={[styles.sub, { color: colors.quiet, marginTop: 8 }]}>Destination</Text>
                {groups.map((row) => {
                  const picked = status?.forwardMessagesToChatId === row.chatId;
                  return (
                    <Pressable
                      key={`dest-${row.chatId}`}
                      style={[styles.groupRow, { borderColor: picked ? colors.accent : colors.line }]}
                      onPress={() =>
                        void run(async () => {
                          const st = await apiFetch<ConnectionStatus>(
                            '/telegram-group-signals/settings/message-forward',
                            {
                              token,
                              method: 'PATCH',
                              body: JSON.stringify({
                                enabled: Boolean(status?.forwardMessagesEnabled),
                                destinationChatId: row.chatId,
                                destinationTitle: row.title,
                              }),
                            },
                          );
                          setStatus(st);
                          setMessage(`Destination: ${row.title}`);
                        })
                      }
                    >
                      <Text style={{ color: colors.text, fontWeight: picked ? '800' : '600', flex: 1 }}>
                        {picked ? '✓ ' : ''}
                        {row.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </>
            ) : (
              <Hint>Load groups, then sync — pick any chat as forward destination.</Hint>
            )}
            <PrimaryButton
              label="Disconnect Telegram"
              variant="ghost"
              onPress={() => void run(async () => {
                await apiFetch('/telegram-group-signals/disconnect', { token, method: 'POST' });
                setMessage('Disconnected.');
              })}
              loading={busy}
            />
          </Card>
        </>
      )}

      <Card>
        <Text style={[styles.label, { color: colors.muted }]}>RECENT SIGNALS</Text>
        {busy && signals.length === 0 ? <ActivityIndicator color={colors.accent} /> : null}
        {signals.map((row) => (
          <View key={row.id} style={[styles.signalRow, { borderColor: colors.line }]}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {row.signal.symbol} {row.signal.direction} · {row.status}
            </Text>
            <Text style={[styles.sub, { color: colors.quiet }]}>
              {row.ingestKind} · SL {row.signal.stopLoss ?? '—'}
            </Text>
          </View>
        ))}
        {signals.length === 0 ? <Hint>No signals yet.</Hint> : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  metric: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  sub: { fontSize: 11, marginTop: 2 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginVertical: 8 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1 },
  signalRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ok: { fontSize: 12, marginBottom: 4 },
  err: { fontSize: 12, marginBottom: 4 },
  autoAcctRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lotsInput: {
    width: 64,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 12,
    textAlign: 'center',
  },
});