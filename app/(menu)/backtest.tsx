import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';


type BrokerAccount = { id: string; brokerName: string; connectionStatus: string };

type BacktestSummary = {
  summary?: {
    totalTrades?: number;
    wins?: number;
    losses?: number;
    winRate?: number;
    netPoints?: number;
    netUsd?: number;
  };
  message?: string;
};

export default function BacktestScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [accountId, setAccountId] = useState('');
  const [result, setResult] = useState<BacktestSummary | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiFetch<BrokerAccount[]>('/brokers/accounts', { token })
      .then((rows) => {
        setAccounts(rows);
        const connected = rows.find((a) => a.connectionStatus === 'CONNECTED') ?? rows[0];
        if (connected) setAccountId(connected.id);
      })
      .catch(() => undefined);
  }, [token]);

  const run = useCallback(async () => {
    if (!token || !accountId) {
      setError('Connect a broker account on web or mobile first.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const payload = await apiFetch<BacktestSummary>('/strategies/backtest', {
        token,
        method: 'POST',
        body: JSON.stringify({
          accountId,
          strategyId: 'GOLD_SCALP',
          symbol: 'XAUUSD',
          timeframe: 5,
          params: {},
          maxBars: 400,
        }),
      });
      setResult(payload);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Backtest failed.');
    } finally {
      setBusy(false);
    }
  }, [accountId, token]);

  return (
    <Screen scroll>
      <Eyebrow>TRADE NEXUS AI</Eyebrow>
      <Title>Quick backtest</Title>
      <Hint>GOLD_SCALP · XAUUSD M5 · same API as web Backtest (lite summary).</Hint>

      <Card>
        <Text style={styles.label}>Broker account</Text>
        <View style={styles.pickerWrap}>
          <Picker
            selectedValue={accountId}
            onValueChange={(v) => setAccountId(String(v))}
            dropdownIconColor={colors.mint}
            style={styles.picker}
          >
            {accounts.map((a) => (
              <Picker.Item key={a.id} label={`${a.brokerName} (${a.connectionStatus})`} value={a.id} />
            ))}
          </Picker>
        </View>
        <PrimaryButton label={busy ? 'Running…' : 'Run backtest'} onPress={() => void run()} disabled={busy} loading={busy} />
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {result?.summary && (
        <Card>
          <Text style={styles.stat}>Trades: {result.summary.totalTrades ?? 0}</Text>
          <Text style={styles.stat}>Win rate: {((result.summary.winRate ?? 0) * 100).toFixed(1)}%</Text>
          <Text style={styles.stat}>Net points: {result.summary.netPoints?.toFixed(1) ?? '0'}</Text>
          <Text style={styles.stat}>Net USD (0.01 lot): ${result.summary.netUsd?.toFixed(2) ?? '0.00'}</Text>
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
  stat: { color: theme.text, fontSize: 13, marginBottom: 6 },
  error: { color: theme.red, marginTop: 10 },
  });
}
