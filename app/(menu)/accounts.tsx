import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { ProfitLockCard, type ProfitLockGate } from '@/components/ProfitLockCard';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { describePlanError } from '@/lib/plan-errors';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';

type ConnectionStatus = 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'UNKNOWN' | 'DEGRADED';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  serverName?: string;
  connectionMode?: 'CLUSTER' | 'HOST';
  connectionStatus: ConnectionStatus;
  lastConnectionError?: string;
  dailyMinProfitUsd?: number;
  dailyProfitLockGivebackPct?: number;
  dailyProfitLockKeepTrading?: boolean;
  dailyMinProfitGate?: ProfitLockGate | null;
};

type AccountPosition = { ticket: number; profit?: number };
type AccountPendingOrder = { ticket: number; symbol: string };

export default function AccountsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const { token, signOut } = useAuth();
  const [rows, setRows] = useState<BrokerAccount[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);

  const [platform, setPlatform] = useState<'MT4' | 'MT5'>('MT5');
  const [displayName, setDisplayName] = useState('');
  const [brokerName, setBrokerName] = useState('');
  const [serverName, setServerName] = useState('');
  const [accountLogin, setAccountLogin] = useState('');
  const [password, setPassword] = useState('');
  const [connectionMode, setConnectionMode] = useState<'CLUSTER' | 'HOST'>('CLUSTER');
  const [port, setPort] = useState('443');

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const data = await apiFetch<BrokerAccount[]>('/brokers/accounts', { token });
      setRows(data);
    } catch (e) {
      setError(describePlanError(e, 'Could not load accounts'));
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function upsertRow(updated: BrokerAccount) {
    setRows((prev) => {
      const i = prev.findIndex((r) => r.id === updated.id);
      if (i < 0) return [updated, ...prev];
      const next = [...prev];
      next[i] = updated;
      return next;
    });
  }

  async function runTerminalAction(accountId: string, action: 'connect' | 'disconnect' | 'status') {
    if (!token) return;
    setBusyId(accountId);
    setMessage('');
    setError('');
    try {
      const updated = await apiFetch<BrokerAccount>(
        `/brokers/accounts/${accountId}/${action}`,
        { method: action === 'status' ? 'GET' : 'POST', token },
      );
      upsertRow(updated);
      if (action === 'connect') setMessage('Terminal connect requested.');
      if (action === 'disconnect') setMessage('Disconnected.');
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Action failed';
      setError(msg);
    } finally {
      setBusyId('');
    }
  }

  async function prepareAccountTradeAction(
    account: BrokerAccount,
    action: 'close-all' | 'close-profitable' | 'close-losing' | 'delete-pending',
  ) {
    if (!token || account.platform !== 'MT5' || account.connectionStatus !== 'CONNECTED') return;
    setBusyId(account.id);
    setError('');
    setMessage('');
    try {
      if (action === 'delete-pending') {
        const preview = await apiFetch<{ orders: AccountPendingOrder[] }>(
          `/brokers/accounts/${account.id}/pending-orders`,
          { token },
        );
        const orders = preview.orders ?? [];
        if (orders.length === 0) {
          setMessage(`${brokerAccountLabel(account)}: no pending orders.`);
          setBusyId('');
          return;
        }
        Alert.alert(
          'Delete pending orders?',
          `Delete ${orders.length} pending order(s) on ${brokerAccountLabel(account)}?`,
          [
            { text: 'Cancel', style: 'cancel', onPress: () => setBusyId('') },
            {
              text: 'Delete all',
              style: 'destructive',
              onPress: () => void (async () => {
                try {
                  const result = await apiFetch<{ requested: number; canceled: number }>(
                    `/brokers/accounts/${account.id}/pending-orders`,
                    { method: 'DELETE', token },
                  );
                  setMessage(`${brokerAccountLabel(account)}: deleted ${result.canceled}/${result.requested} pending order(s).`);
                } catch (e) {
                  setError(describePlanError(e, 'Could not delete pending orders.'));
                } finally {
                  setBusyId('');
                }
              })(),
            },
          ],
        );
        return;
      }

      const preview = await apiFetch<{ positions: AccountPosition[] }>(
        `/brokers/accounts/${account.id}/positions`,
        { token },
      );
      const allPositions = preview.positions ?? [];
      const positions = action === 'close-profitable'
        ? allPositions.filter((row) => (row.profit ?? 0) > 0)
        : action === 'close-losing'
          ? allPositions.filter((row) => (row.profit ?? 0) < 0)
          : allPositions;
      if (positions.length === 0) {
        setMessage(`${brokerAccountLabel(account)}: no matching open positions.`);
        setBusyId('');
        return;
      }
      const label = action === 'close-profitable' ? 'profitable' : action === 'close-losing' ? 'losing' : 'open';
      Alert.alert(
        `Close ${label} positions?`,
        `Close ${positions.length} ${label} position(s) on ${brokerAccountLabel(account)} at market?`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => setBusyId('') },
          {
            text: 'Close positions',
            style: 'destructive',
            onPress: () => void (async () => {
              try {
                const result = await apiFetch<{ outcomes?: Array<{ ok: boolean }> }>(
                  '/brokers/accounts/close-positions/bulk',
                  {
                    method: 'POST',
                    token,
                    body: JSON.stringify({
                      accountIds: [account.id],
                      tickets: positions.map((row) => row.ticket),
                      slippage: 30,
                    }),
                  },
                );
                const closed = result.outcomes?.filter((row) => row.ok).length ?? 0;
                setMessage(`${brokerAccountLabel(account)}: closed ${closed}/${positions.length} ${label} position(s).`);
              } catch (e) {
                setError(describePlanError(e, 'Could not close the selected positions.'));
              } finally {
                setBusyId('');
              }
            })(),
          },
        ],
      );
    } catch (e) {
      setError(describePlanError(e, 'Could not load this account’s trades.'));
      setBusyId('');
    }
  }

  function confirmRemove(account: BrokerAccount) {
    Alert.alert(
      'Remove broker account?',
      `${brokerAccountLabel(account)}\n\nDisconnects MetaRPC, deletes auto-trade setup, and removes this login from your list.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (!token) return;
              setBusyId(account.id);
              setError('');
              setMessage('');
              try {
                await apiFetch<{ ok: boolean }>(`/brokers/accounts/${account.id}`, {
                  method: 'DELETE',
                  token,
                });
                setRows((prev) => prev.filter((r) => r.id !== account.id));
                setMessage('Account removed.');
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Could not remove account');
              } finally {
                setBusyId('');
              }
            })();
          },
        },
      ],
    );
  }

  function confirmDisconnect(account: BrokerAccount) {
    Alert.alert(
      'Disconnect broker?',
      `${brokerAccountLabel(account)}\n\nAuto trade stops when terminal is disconnected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => void runTerminalAction(account.id, 'disconnect') },
      ],
    );
  }

  async function createAccount() {
    if (!token) return;
    if (!displayName.trim() || !brokerName.trim() || !serverName.trim() || !accountLogin.trim() || !password) {
      setError('Fill account name, broker, server, login and password.');
      return;
    }
    if (connectionMode === 'HOST' && !port.trim()) {
      setError('Port required for host connection.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const body: Record<string, string | number> = {
        platform,
        displayName: displayName.trim(),
        brokerName: brokerName.trim(),
        serverName: serverName.trim(),
        accountLogin: accountLogin.trim(),
        password,
        connectionMode,
      };
      if (connectionMode === 'HOST') body.port = Number(port);
      const created = await apiFetch<BrokerAccount>('/brokers/accounts', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
      setRows((prev) => [created, ...prev]);
      setMessage('Account saved. Tap Connect to link MetaRPC terminal.');
      setShowAdd(false);
      setDisplayName('');
      setBrokerName('');
      setServerName('');
      setAccountLogin('');
      setPassword('');
    } catch (e) {
      setError(describePlanError(e, 'Could not add account'));
    } finally {
      setSaving(false);
    }
  }

  const canConnect = (status: ConnectionStatus) =>
    status === 'DISCONNECTED' || status === 'UNKNOWN' || status === 'DEGRADED';
  const canDisconnect = (status: ConnectionStatus) =>
    status === 'CONNECTED' || status === 'CONNECTING' || status === 'DEGRADED';

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <View>
        <Eyebrow>NEW CONNECTION · SAVED TERMINALS</Eyebrow>
        <Title>Broker accounts</Title>
        <Hint>Add MT5, then Connect — same MetaRPC flow as web. Disconnect saves MetaRPC billing when not trading.</Hint>
      </View>

      <PlanUsageBanner />

      {message ? <Text style={styles.ok}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        label={showAdd ? 'Hide add form' : 'Add broker account'}
        variant="ghost"
        onPress={() => setShowAdd((v) => !v)}
      />

      {showAdd && (
        <Card>
          <Text style={styles.formTitle}>Add broker account</Text>
          <Text style={styles.label}>Platform</Text>
          <View style={styles.pickerWrap}>
            <Picker selectedValue={platform} onValueChange={(v) => setPlatform(v as 'MT4' | 'MT5')} style={styles.picker}>
              <Picker.Item label="MT5" value="MT5" />
              <Picker.Item label="MT4" value="MT4" />
            </Picker>
          </View>
          <Text style={styles.label}>Account name</Text>
          <TextInput style={styles.input} value={displayName} onChangeText={setDisplayName} placeholder="e.g. Main live" placeholderTextColor={colors.quiet} />
          <Text style={styles.label}>Broker company</Text>
          <TextInput style={styles.input} value={brokerName} onChangeText={setBrokerName} placeholder="e.g. IC Markets" placeholderTextColor={colors.quiet} />
          <Text style={styles.label}>Connection</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={connectionMode}
              onValueChange={(v) => setConnectionMode(v as 'CLUSTER' | 'HOST')}
              style={styles.picker}
            >
              <Picker.Item label="Broker server (cluster)" value="CLUSTER" />
              <Picker.Item label="Host + port" value="HOST" />
            </Picker>
          </View>
          <Text style={styles.label}>{connectionMode === 'CLUSTER' ? 'Server name' : 'Host IP'}</Text>
          <TextInput
            style={styles.input}
            value={serverName}
            onChangeText={setServerName}
            placeholder={connectionMode === 'CLUSTER' ? 'Broker-Server-Live' : '183.36.36.88'}
            placeholderTextColor={colors.quiet}
            autoCapitalize="none"
          />
          {connectionMode === 'HOST' && (
            <>
              <Text style={styles.label}>Port</Text>
              <TextInput style={styles.input} value={port} onChangeText={setPort} keyboardType="number-pad" placeholder="443" placeholderTextColor={colors.quiet} />
            </>
          )}
          <Text style={styles.label}>Login</Text>
          <TextInput style={styles.input} value={accountLogin} onChangeText={setAccountLogin} keyboardType="number-pad" placeholderTextColor={colors.quiet} />
          <Text style={styles.label}>Password</Text>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholderTextColor={colors.quiet} />
          <PrimaryButton label="Save account" onPress={() => void createAccount()} loading={saving} disabled={saving} />
        </Card>
      )}

      {rows.length === 0 && !showAdd ? (
        <Card>
          <Text style={styles.emptyTitle}>No accounts</Text>
          <Hint>Tap Add broker account above, or add on web then Refresh.</Hint>
        </Card>
      ) : (
        rows.map((row) => (
          <Card key={row.id}>
            <View style={styles.rowTop}>
              <Text style={styles.broker}>{brokerAccountTitle(row)}</Text>
              <Text style={styles.platform}>{row.platform}</Text>
            </View>
            <Text style={styles.login}>
              {row.brokerName} · login {row.accountLogin}
            </Text>
            {row.serverName ? <Text style={styles.server}>{row.serverName}</Text> : null}
            <Text
              style={[
                styles.status,
                row.connectionStatus === 'CONNECTED' ? styles.statusOk : styles.statusIdle,
              ]}
            >
              {row.connectionStatus}
            </Text>
            {row.lastConnectionError ? <Text style={styles.errLine}>{row.lastConnectionError}</Text> : null}
            <View style={styles.actions}>
              {canConnect(row.connectionStatus) && (
                <PrimaryButton
                  label={busyId === row.id ? '…' : 'Connect'}
                  disabled={!!busyId}
                  loading={busyId === row.id}
                  onPress={() => void runTerminalAction(row.id, 'connect')}
                />
              )}
              {canDisconnect(row.connectionStatus) && (
                <PrimaryButton
                  label="Disconnect"
                  variant="danger"
                  disabled={!!busyId}
                  loading={busyId === row.id}
                  onPress={() => confirmDisconnect(row)}
                />
              )}
              <PrimaryButton
                label="Status"
                variant="ghost"
                disabled={!!busyId}
                onPress={() => void runTerminalAction(row.id, 'status')}
              />
              <PrimaryButton
                label="Remove"
                variant="danger"
                disabled={!!busyId || row.connectionStatus === 'CONNECTING'}
                onPress={() => confirmRemove(row)}
              />
            </View>
            {row.platform === 'MT5' && row.connectionStatus === 'CONNECTED' ? (
              <View style={styles.tradeActions}>
                <PrimaryButton
                  label="Close All Positions"
                  variant="danger"
                  disabled={!!busyId}
                  loading={busyId === row.id}
                  onPress={() => void prepareAccountTradeAction(row, 'close-all')}
                />
                <PrimaryButton
                  label="Close Profitable Positions"
                  variant="ghost"
                  disabled={!!busyId}
                  onPress={() => void prepareAccountTradeAction(row, 'close-profitable')}
                />
                <PrimaryButton
                  label="Close Losing Positions"
                  variant="ghost"
                  disabled={!!busyId}
                  onPress={() => void prepareAccountTradeAction(row, 'close-losing')}
                />
                <PrimaryButton
                  label="Delete Pending Orders"
                  variant="danger"
                  disabled={!!busyId}
                  onPress={() => void prepareAccountTradeAction(row, 'delete-pending')}
                />
              </View>
            ) : null}
            {row.platform === 'MT5' && token ? (
              <ProfitLockCard account={row} token={token} onSaved={(updated) => upsertRow(updated)} />
            ) : null}
          </Card>
        ))
      )}

      <PrimaryButton label="Refresh list" onPress={() => void onRefresh()} loading={refreshing} variant="ghost" />
      <PrimaryButton label="Sign out" onPress={() => void signOut()} variant="danger" />
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  broker: { color: theme.text, fontSize: 16, fontWeight: '600' },
  platform: { color: theme.muted, fontSize: 12 },
  login: { color: theme.muted, fontSize: 13, marginTop: 4 },
  server: { color: theme.quiet, fontSize: 11, marginTop: 2 },
  status: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', marginTop: 6 },
  statusOk: { color: theme.mint },
  statusIdle: { color: theme.quiet },
  errLine: { color: theme.red, fontSize: 11, marginTop: 6, lineHeight: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  tradeActions: { gap: 8, marginTop: 10 },
  emptyTitle: { color: theme.text, fontSize: 14, fontWeight: '600' },
  error: { color: theme.red, fontSize: 12 },
  ok: { color: theme.mint, fontSize: 12 },
  formTitle: { color: theme.text, fontSize: 14, fontWeight: '600' },
  label: { color: theme.muted, fontSize: 12, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    backgroundColor: theme.bg,
    fontSize: 14,
  },
  pickerWrap: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: theme.bg,
  },
  picker: { color: theme.text },
  });
}
