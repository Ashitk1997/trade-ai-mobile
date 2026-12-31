import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BrokerTradeHistory } from '@/components/BrokerTradeHistory';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';


type Report = {
  /** Live rupees for a dollar; missing when no rate is known. */
  usdInr?: number;
  period?: string;
  trades?: Array<{
    ticket: number;
    strategyId?: string;
    side?: string;
    symbol?: string;
    entry?: number;
    exit?: number;
    exitReason?: string;
    pips?: number;
    usd?: number;
    inr?: number;
    highPrice?: number;
    highPips?: number;
    highUsd?: number;
    closedAt?: string;
  }>;
  byStrategy?: Array<{ strategyId?: string; trades?: number; wins?: number; losses?: number; usd?: number; inr?: number; pips?: number }>;
  totals?: {
    trades?: number; wins?: number; losses?: number; pips?: number; usd?: number; inr?: number;
    high?: { trades: number; pips: number; usd: number; inr?: number; missedUsd: number };
  };
};

export default function ReportsScreen() {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const [period, setPeriod] = useState<'day' | 'week'>('day');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      setReport(
        await apiFetch<Report>(`/auto-trade/reports?period=${period}`, { token }),
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load report.');
    } finally {
      setBusy(false);
    }
  }, [period, token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen scroll>
      <Eyebrow>TRADE NEXUS AI</Eyebrow>
      <Title>Trade reports</Title>
      <Hint>Auto-trade journal + broker MT5 closes (same as web Reports).</Hint>

      <View style={styles.toggleRow}>
        {(['day', 'week'] as const).map((p) => (
          <Pressable
            key={p}
            onPress={() => setPeriod(p)}
            style={[styles.toggle, period === p && styles.toggleActive]}
          >
            <Text style={[styles.toggleText, period === p && styles.toggleTextActive]}>{p === 'day' ? 'Today' : 'Week'}</Text>
          </Pressable>
        ))}
      </View>

      <PrimaryButton label={busy ? 'Loading…' : 'Refresh'} onPress={() => void load()} disabled={busy} />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {report && (
        <>
          <Card>
            <Text style={styles.statLabel}>Total P/L</Text>
            <Text style={styles.statValue}>
              {report.totals?.usd?.toFixed(2) ?? '0.00'} USD
              {report.totals?.inr !== undefined ? ` · ₹${report.totals.inr.toFixed(0)}` : ''}
            </Text>
            <Text style={styles.meta}>
              {report.totals?.trades ?? 0} trades · {report.totals?.wins ?? 0} wins · {report.totals?.losses ?? 0} losses
            </Text>
            {report.usdInr ? <Text style={styles.meta}>$1 = ₹{report.usdInr.toFixed(2)} (live rate)</Text> : null}
            <Text style={styles.meta}>Pips: {report.totals?.pips?.toFixed(1) ?? '0.0'}</Text>
            {report.totals?.high ? (
              <Text style={[styles.meta, { color: '#e7b66c' }]}>
                🚀 High P/L {report.totals.high.usd.toFixed(2)} USD{report.totals.high.inr === undefined ? '' : ` · ₹${report.totals.high.inr.toFixed(0)}`} · {report.totals.high.pips.toFixed(1)} pips
                {'\n'}Missed {report.totals.high.missedUsd.toFixed(2)} USD ({report.totals.high.trades} trades)
              </Text>
            ) : null}
            {(report.byStrategy ?? []).slice(0, 6).map((row) => (
              <View key={row.strategyId} style={styles.row}>
                <Text style={styles.label}>{row.strategyId}</Text>
                <Text style={styles.value}>
                  {row.trades ?? 0} trades · {row.wins ?? 0}/{row.losses ?? 0} W/L · ${row.usd?.toFixed(2) ?? '0.00'}
                </Text>
              </View>
            ))}
          </Card>

          <Card>
            <Text style={styles.historyTitle}>{period === 'day' ? "Today's closed trades (IST)" : 'This week’s closed trades (IST)'}</Text>
            {(report.trades ?? []).length === 0 ? (
              <Text style={styles.meta}>No auto-trade closures in this period.</Text>
            ) : (
              report.trades!.map((trade) => (
                <View key={trade.ticket} style={styles.tradeRow}>
                  <View style={styles.tradeMain}>
                    <Text style={styles.label}>{trade.symbol ?? '—'} · {trade.side ?? '—'} · #{trade.ticket}</Text>
                    <Text style={styles.meta}>
                      {trade.closedAt ? new Date(trade.closedAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                      }) : 'Time unavailable'}
                      {trade.exitReason ? ` · ${trade.exitReason}` : ''}
                    </Text>
                    {trade.strategyId ? <Text style={styles.meta}>{trade.strategyId}</Text> : null}
                    {trade.entry !== undefined && trade.exit !== undefined ? (
                      <Text style={styles.meta}>{trade.entry} → {trade.exit}</Text>
                    ) : null}
                  </View>
                  <View style={styles.tradePnl}>
                    <Text style={trade.usd !== undefined && trade.usd < 0 ? styles.negative : styles.positive}>
                      {trade.usd !== undefined && trade.usd > 0 ? '+' : ''}${trade.usd?.toFixed(2) ?? '0.00'}
                    </Text>
                    <Text style={styles.meta}>{trade.pips?.toFixed(1) ?? '0.0'} pips</Text>
                    {trade.highUsd === undefined ? null : (
                      <Text style={[styles.meta, { color: '#e7b66c' }]}>High {trade.highPrice} · +${trade.highUsd.toFixed(2)}</Text>
                    )}
                  </View>
                </View>
              ))
            )}
          </Card>

          <BrokerTradeHistory limit={60} />
        </>
      )}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  toggleRow: { flexDirection: 'row', gap: 8, marginBottom: 12, marginTop: 8 },
  toggle: { ...buttonLayout.chip, borderWidth: 1, borderColor: theme.line },
  toggleActive: { backgroundColor: theme.mintDim, borderColor: '#3b5648' },
  toggleText: buttonLabelText('chip', theme.muted),
  toggleTextActive: { color: theme.mint },
  statLabel: { color: theme.quiet, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 },
  statValue: { color: theme.mint, fontSize: 22, fontWeight: '700', marginVertical: 6 },
  meta: { color: theme.muted, fontSize: 12, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderTopColor: theme.line, borderTopWidth: 1 },
  label: { color: theme.text, fontSize: 12 },
  value: { color: theme.muted, fontSize: 11 },
  historyTitle: { color: theme.text, fontSize: 14, fontWeight: '700' },
  tradeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopColor: theme.line, borderTopWidth: 1 },
  tradeMain: { flex: 1, gap: 3 },
  tradePnl: { alignItems: 'flex-end', gap: 3 },
  positive: { color: theme.mint, fontSize: 13, fontWeight: '700' },
  negative: { color: theme.red, fontSize: 13, fontWeight: '700' },
  error: { color: theme.red, marginVertical: 10 },
  });
}
