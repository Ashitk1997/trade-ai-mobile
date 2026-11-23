import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, PrimaryButton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { ApiError, apiFetch } from '@/lib/api';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';


type HistoryRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  profit?: number;
  closedAt?: number;
};

export function BrokerTradeHistory({ limit = 40 }: { limit?: number }) {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const payload = await apiFetch<{ trades?: HistoryRow[] }>(
        `/brokers/accounts/trade-history?pageSize=${limit}`,
        { token },
      );
      setRows(Array.isArray(payload.trades) ? payload.trades : []);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load broker history.');
    } finally {
      setBusy(false);
    }
  }, [limit, token]);

  useEffect(() => {
    void load();
  }, [load]);

  function formatClosed(sec?: number) {
    if (!sec) return '—';
    return new Date(sec * 1000).toLocaleString();
  }

  return (
    <Card>
      <View style={styles.head}>
        <Text style={styles.title}>Broker closed trades</Text>
        <PrimaryButton label="Refresh" variant="ghost" onPress={() => void load()} disabled={busy} loading={busy} />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!busy && rows.length === 0 ? <Text style={styles.meta}>No recent MT5 closes.</Text> : null}
      {rows.map((row) => (
        <View key={`${row.accountId}-${row.ticket}-${row.closedAt ?? 0}`} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.main}>
              {row.symbol} · {row.side} · #{row.ticket}
            </Text>
            <Text style={styles.meta}>{brokerAccountLabel(row)}</Text>
            <Text style={styles.meta}>{formatClosed(row.closedAt)} · {row.volume} lots @ {row.priceOpen}</Text>
          </View>
          <Text style={[(row.profit ?? 0) >= 0 ? styles.pos : styles.neg]}>
            {row.profit !== undefined ? row.profit.toFixed(2) : '—'}
          </Text>
        </View>
      ))}
    </Card>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: theme.text, fontSize: 14, fontWeight: '700', flex: 1 },
  meta: { color: theme.muted, fontSize: 11 },
  main: { color: theme.text, fontSize: 12, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.line,
  },
  pos: { color: theme.mint, fontSize: 13, fontWeight: '700' },
  neg: { color: theme.red, fontSize: 13, fontWeight: '700' },
  error: { color: theme.red, fontSize: 12 },
  });
}
