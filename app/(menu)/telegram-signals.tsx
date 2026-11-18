import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';

function normalizeGroups(payload: unknown): GroupRow[] {
  if (!Array.isArray(payload)) return [];
  return payload
    .map((row) => {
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

type ConnectionStatus = {
  status: string;
  phoneNumberMasked?: string;
  notifyLiveSignals?: boolean;
  enabledGroups?: number;
};

type GroupRow = { chatId: string; title: string; enabled: boolean };
type SignalRow = {
  id: string;
  status: string;
  signal: { symbol: string; direction: string; stopLoss: number };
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

  const reload = useCallback(async () => {
    if (!token) return;
    const [st, gr, sg] = await Promise.all([
      apiFetch<ConnectionStatus>('/telegram-group-signals/status', { token }),
      apiFetch<GroupRow[]>('/telegram-group-signals/groups', { token }),
      apiFetch<SignalRow[]>('/telegram-group-signals/signals?limit=25', { token }),
    ]);
    setStatus(st);
      setGroups(normalizeGroups(gr));
    setSignals(sg);
  }, [token]);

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
        <Hint>Connect your Telegram user, enable groups, read parsed signals — no auto-trade.</Hint>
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
            <View style={styles.rowBetween}>
              <Text style={[styles.label, { color: colors.muted }]}>BOT NOTIFY</Text>
              <Switch
                value={Boolean(status?.notifyLiveSignals)}
                onValueChange={(enabled) => void run(async () => {
                  await apiFetch('/telegram-group-signals/settings/notify-live', {
                    token,
                    method: 'PATCH',
                    body: JSON.stringify({ enabled }),
                  });
                })}
              />
            </View>
            <Hint>Optional mirror to your Telegram bot chat.</Hint>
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
              {row.ingestKind} · SL {row.signal.stopLoss}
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
});