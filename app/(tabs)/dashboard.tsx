import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { PositionsList, useOpenPositions } from '@/components/open-positions';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { POSITIONS_POLL_MS } from '@/lib/positions-poll';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  brokerName: string;
  accountLogin: string;
  displayName?: string;
  connectionStatus: string;
};

export default function DashboardScreen() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [accountId, setAccountId] = useState('all');
  const [accountError, setAccountError] = useState('');
  const [selectedSummary, setSelectedSummary] = useState<{ totalBalance?: number; totalEquity?: number; currency?: string } | null>(null);
  const connectedAccounts = useMemo(() => accounts.filter((account) => account.connectionStatus === 'CONNECTED'), [accounts]);
  const warmTickTargets = useMemo(
    () => connectedAccounts.map((account) => ({ accountId: account.id, symbol: 'XAUUSD' })),
    [connectedAccounts],
  );
  const { positions, summary, loading, refreshing, error, tickLive, reload } = useOpenPositions(
    token,
    connectedAccounts.length > 0,
    POSITIONS_POLL_MS,
    warmTickTargets,
  );

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    try {
      const rows = await apiFetch<BrokerAccount[]>('/brokers/accounts', { token, skipLoader: true });
      setAccounts(rows);
      setAccountError('');
    } catch (e) {
      setAccountError(e instanceof Error ? e.message : 'Could not load accounts');
    }
  }, [token]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (!token || accountId === 'all') {
      setSelectedSummary(null);
      return;
    }
    let active = true;
    void apiFetch<{ summary?: { totalBalance?: number; totalEquity?: number; currency?: string } }>(
      `/brokers/accounts/${accountId}/positions`,
      { token, skipLoader: true },
    ).then((data) => {
      if (active) setSelectedSummary(data.summary ?? null);
    }).catch(() => {
      if (active) setSelectedSummary(null);
    });
    return () => { active = false; };
  }, [accountId, token]);

  const visiblePositions = useMemo(
    () => accountId === 'all' ? positions : positions.filter((position) => position.accountId === accountId),
    [accountId, positions],
  );
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const floating = accountId === 'all'
    ? summary?.totalFloatingProfit ?? positions.reduce((total, row) => total + (row.profit ?? 0), 0)
    : visiblePositions.reduce((total, row) => total + (row.profit ?? 0), 0);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => { void loadAccounts(); void reload(false); }}>
      <View>
        <Eyebrow>TRADING OVERVIEW</Eyebrow>
        <Title>Dashboard</Title>
        <Hint>
          {tickLive
            ? 'Live tick P/L between broker syncs (web-style hybrid).'
            : 'Account performance and open positions at a glance.'}
        </Hint>
      </View>

      <Card>
        <Text style={[styles.label, { color: colors.muted }]}>ACCOUNT VIEW</Text>
        <View style={[styles.pickerWrap, { borderColor: colors.line, backgroundColor: colors.bg }]}>
          <Picker selectedValue={accountId} onValueChange={(value) => setAccountId(String(value))} style={[styles.picker, { color: colors.text }]} dropdownIconColor={colors.accent}>
            <Picker.Item label="All accounts" value="all" />
            {accounts.map((account) => <Picker.Item key={account.id} label={brokerAccountLabel(account)} value={account.id} />)}
          </Picker>
        </View>
        {selectedAccount ? <Text style={[styles.subtle, { color: colors.muted }]}>{selectedAccount.platform} · {selectedAccount.connectionStatus}</Text> : null}
      </Card>

      {accountError || error ? <Text style={[styles.error, { color: colors.danger }]}>{accountError || error}</Text> : null}

      <View style={styles.statsRow}>
        <Card>
          <Text style={[styles.label, { color: colors.muted }]}>CONNECTED</Text>
          <Text style={[styles.metric, { color: colors.text }]}>{accountId === 'all' ? connectedAccounts.length : selectedAccount?.connectionStatus === 'CONNECTED' ? 1 : 0}</Text>
          <Text style={[styles.subtle, { color: colors.quiet }]}>{accountId === 'all' ? 'broker accounts' : 'selected account'}</Text>
        </Card>
        <Card>
          <Text style={[styles.label, { color: colors.muted }]}>OPEN POSITIONS</Text>
          <Text style={[styles.metric, { color: colors.text }]}>{visiblePositions.length}</Text>
          <Text style={[styles.subtle, { color: colors.quiet }]}>{accountId === 'all' ? 'across all accounts' : 'on this account'}</Text>
        </Card>
      </View>

      <Card>
        <Text style={[styles.label, { color: colors.muted }]}>{accountId === 'all' ? 'TOTAL FLOATING P/L' : 'ACCOUNT FLOATING P/L'}</Text>
        <Text style={[styles.balance, { color: floating >= 0 ? colors.accent : colors.danger }]}>
          {floating >= 0 ? '+' : ''}{floating.toFixed(2)}{summary?.currency ? ` ${summary.currency}` : ''}
        </Text>
        {(accountId === 'all' ? summary?.totalEquity : selectedSummary?.totalEquity) !== undefined ? (
          <Text style={[styles.subtle, { color: colors.muted }]}>Equity {(accountId === 'all' ? summary?.totalEquity : selectedSummary?.totalEquity)?.toFixed(2)} · Balance {(accountId === 'all' ? summary?.totalBalance : selectedSummary?.totalBalance)?.toFixed(2) ?? '—'}</Text>
        ) : null}
        {loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}
        <PrimaryButton label={refreshing ? 'Refreshing…' : 'Refresh dashboard'} variant="ghost" onPress={() => { void loadAccounts(); void reload(false); }} loading={refreshing} />
      </Card>

      <Card>
        <Text style={[styles.label, { color: colors.muted }]}>{accountId === 'all' ? 'ALL OPEN POSITIONS' : 'ACCOUNT POSITIONS'}</Text>
        <PositionsList rows={visiblePositions} showAccount={accountId === 'all'} emptyLabel="No open positions for this view" />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pickerWrap: { borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  picker: { height: 50 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  metric: { fontSize: 25, fontWeight: '800', marginTop: 4 },
  balance: { fontSize: 27, fontWeight: '800', marginVertical: 5 },
  subtle: { fontSize: 11, marginTop: 3 },
  error: { fontSize: 12 },
  loader: { marginVertical: 10 },
  statsRow: { flexDirection: 'row', gap: 10 },
});