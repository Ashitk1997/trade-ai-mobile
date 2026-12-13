import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card, Hint, Screen } from '@/components/ui';
import { Fact, Metric, MetricGrid, Notice, SectionTitle } from '@/components/OwnerUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { day, money, ownerFetch, type OwnerMrpcUsage, type OwnerWallet } from '@/lib/owner';

/** Read-only MRPC cost view. Recording recharges and reconciliations stays on the web console. */
export default function OwnerMrpcScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [wallet, setWallet] = useState<OwnerWallet | null>(null);
  const [usage, setUsage] = useState<OwnerMrpcUsage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    const month = new Date().toISOString().slice(0, 7);
    const [w, u] = await Promise.allSettled([
      ownerFetch<OwnerWallet>(token, '/api/v1/billing/company-wallet'),
      ownerFetch<OwnerMrpcUsage>(token, `/api/v1/billing/mrpc-usage?groupBy=customer&month=${month}`),
    ]);
    if (w.status === 'fulfilled') setWallet(w.value);
    if (u.status === 'fulfilled') setUsage(u.value);
    const failed = [w, u].find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (failed) setError(failed.reason instanceof Error ? failed.reason.message : 'Load failed.');
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load()}>
      <Hint>Estimates from terminal connected-hours. Record recharges and monthly reconciliation on the web owner console.</Hint>
      {error ? <Notice tone="error" text={error} /> : null}
      {wallet ? (
        <MetricGrid>
          <Metric
            label="Estimated balance"
            value={money(wallet.estimate.estimatedBalance, wallet.currency)}
            hint={wallet.estimate.lowBalance ? 'LOW — recharge soon' : `alert below ${money(wallet.lowBalanceThreshold, wallet.currency)}`}
            warn={wallet.estimate.lowBalance}
          />
          <Metric
            label="Provider balance"
            value={wallet.providerReportedBalance === null ? '—' : money(wallet.providerReportedBalance, wallet.currency)}
            hint={wallet.providerBalanceAsOf ? `as of ${day(wallet.providerBalanceAsOf)}` : 'not recorded'}
          />
          <Metric
            label="Used since snapshot"
            value={money(wallet.estimate.estimatedUsageCostSinceSnapshot, wallet.currency)}
            hint={`${wallet.estimate.usageHoursSinceSnapshot} terminal-hours`}
          />
          <Metric label="Rate" value={money(wallet.ratePerTerminalHour, wallet.currency)} hint="per terminal-hour" />
        </MetricGrid>
      ) : null}
      {wallet?.estimate.note ? <Text style={styles.note}>{wallet.estimate.note}</Text> : null}

      {usage ? (
        <Card>
          <SectionTitle>{`Usage ${usage.month}`}</SectionTitle>
          <Fact label="Total">
            {usage.totalConnectedHours} h · {money(usage.totalEstimatedCost, usage.currency)}
          </Fact>
          {usage.rows.length === 0 ? (
            <Hint>No usage this month.</Hint>
          ) : (
            usage.rows.map((r) => (
              <Text key={r.customerId} style={styles.line}>
                {r.customerEmail ?? r.customerId} · {r.terminals} terminal(s) · {r.connectedHours} h · {money(r.estimatedCost, usage.currency)}
              </Text>
            ))
          )}
        </Card>
      ) : null}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    note: { color: theme.quiet, fontSize: 11, lineHeight: 16 },
    line: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  });
}
