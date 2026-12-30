import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, Screen, Title } from '@/components/ui';
import { Metric, MetricGrid, Notice, SectionTitle } from '@/components/OwnerUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { day, inr, money, ownerFetch, type OwnerOverview } from '@/lib/owner';

const SECTIONS: Array<{ label: string; hint: string; href: Href }> = [
  { label: 'Customers', hint: 'Plans, add-ons, limits, ban', href: '/(menu)/owner-customers' },
  { label: 'Strategies', hint: 'Show or hide for customers', href: '/(menu)/owner-strategies' },
  { label: 'Plans & access', hint: 'Prices, features, visibility', href: '/(menu)/owner-plans' },
  { label: 'UPI payments', hint: 'Approve or reject', href: '/(menu)/owner-payments' },
  { label: 'MRPC cost', hint: 'Wallet and usage by customer', href: '/(menu)/owner-mrpc' },
];

export default function OwnerDashboardScreen() {
  const styles = useThemedStyles(createStyles);
  const { token, user } = useAuth();
  const [data, setData] = useState<OwnerOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      setData(await ownerFetch<OwnerOverview>(token, '/api/v1/admin/owner/overview'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the owner dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  if (user?.role !== 'super_admin') {
    return (
      <Screen>
        <Notice tone="error" text="Super admin access is required." />
      </Screen>
    );
  }

  const a = data?.attention;
  const attention = a
    ? [
        { n: a.pendingPayments, label: 'UPI payments waiting for approval', href: '/(menu)/owner-payments' as Href },
        { n: a.expiringIn7Days, label: 'plans / add-ons ending in 7 days', href: '/(menu)/owner-customers' as Href },
        { n: a.orderIntentsNeedingCheck, label: 'automated orders need a manual check (web: Operations)', href: null },
        { n: a.terminalsInError, label: 'MT5 terminals in error (web: Operations)', href: null },
        { n: a.telegramSignalsFailed24h, label: 'Telegram signal executions failed (24 h)', href: null },
        { n: a.tradingActionErrors24h, label: 'failed trading actions (24 h, web: Audit)', href: null },
      ].filter((x) => x.n > 0)
    : [];
  const margin = data?.mrpc && data.mrpc.currency === 'INR' ? data.revenue.thisMonth.amountInr - data.mrpc.totalEstimatedCost : null;

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load()}>
      <Eyebrow>OWNER</Eyebrow>
      <Title>Business overview</Title>
      {data ? <Hint>Updated {new Date(data.generatedAt).toLocaleTimeString()} · pull to refresh</Hint> : null}
      {error ? <Notice tone="error" text={error} /> : null}

      <View style={styles.links}>
        {SECTIONS.map((s) => (
          <Pressable key={s.label} style={({ pressed }) => [styles.link, pressed && styles.linkPressed]} onPress={() => router.push(s.href)}>
            <Text style={styles.linkLabel}>{s.label}</Text>
            <Text style={styles.linkHint}>{s.hint}</Text>
          </Pressable>
        ))}
      </View>

      {data ? (
        <>
          <MetricGrid>
            <Metric label="Customers" value={data.customers.total} hint={`${data.customers.suspended} banned`} />
            <Metric label="Active" value={data.customers.byStatus.active ?? 0} hint={`${data.customers.byStatus.trialing ?? 0} on trial`} />
            <Metric label="Expired" value={data.customers.byStatus.past_due ?? 0} hint="renewal needed" warn={(data.customers.byStatus.past_due ?? 0) > 0} />
            <Metric label="Revenue (month)" value={inr(data.revenue.thisMonth.amountInr)} hint={`${data.revenue.thisMonth.payments} UPI · last ${inr(data.revenue.lastMonth.amountInr)}`} />
            <Metric
              label="MRPC cost (est.)"
              value={data.mrpc ? money(data.mrpc.totalEstimatedCost, data.mrpc.currency) : '—'}
              hint={data.mrpc ? `${data.mrpc.totalConnectedHours} terminal-h · ${data.mrpc.month}` : 'not configured'}
            />
            {margin !== null ? <Metric label="Margin (est.)" value={inr(margin)} hint="UPI revenue − MRPC" /> : null}
            <Metric
              label="Terminals"
              value={data.live.terminals.connected ?? 0}
              hint={`${data.live.terminals.error ?? 0} error · ${data.live.terminals.reconnecting ?? 0} reconnecting`}
              warn={(data.live.terminals.error ?? 0) > 0}
            />
            <Metric label="Auto-trade on" value={data.live.autoTradeSessionsOn} hint="strategy sessions" />
            <Metric label="Telegram auto" value={data.live.telegramAutoTradeOn} hint={`${data.live.telegramConnected} connected`} />
          </MetricGrid>

          <Card>
            <SectionTitle>Needs attention</SectionTitle>
            {attention.length === 0 ? (
              <Hint>Nothing needs attention right now.</Hint>
            ) : (
              attention.map((x) => (
                <Pressable key={x.label} disabled={!x.href} onPress={() => x.href && router.push(x.href)}>
                  <Text style={styles.attention}>
                    <Text style={styles.attentionN}>{x.n}</Text> {x.label}
                    {x.href ? <Text style={styles.open}>  Open ›</Text> : null}
                  </Text>
                </Pressable>
              ))
            )}
          </Card>

          {data.attention.expiring.length > 0 ? (
            <Card>
              <SectionTitle>Ending soon</SectionTitle>
              {data.attention.expiring.map((row) => (
                <Pressable
                  key={`${row.customerId}-${row.planId}`}
                  onPress={() => router.push({ pathname: '/(menu)/owner-customer', params: { id: row.customerId } })}
                >
                  <Text style={styles.row}>
                    {row.email ?? row.customerId} · {row.planId}
                    {row.kind === 'addon' ? ' (add-on)' : ''} · {day(row.endsAt)}
                  </Text>
                </Pressable>
              ))}
            </Card>
          ) : null}

          <Card>
            <SectionTitle>Plans</SectionTitle>
            <Hint>
              {Object.entries(data.customers.byPlan)
                .map(([plan, n]) => `${plan}: ${n}`)
                .join(' · ') || 'No subscriptions yet.'}
            </Hint>
            <Text style={styles.small}>
              Server up {Math.round(data.server.uptimeSeconds / 3600)} h · memory {data.server.memoryMb.rss} MB
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    links: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    link: { flexBasis: '47%', flexGrow: 1, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: theme.accent, backgroundColor: theme.accentDim, gap: 3 },
    linkPressed: { opacity: 0.8 },
    linkLabel: { color: theme.text, fontSize: 14, fontWeight: '700' },
    linkHint: { color: theme.muted, fontSize: 11 },
    attention: { color: theme.text, fontSize: 13, lineHeight: 22 },
    attentionN: { color: theme.danger, fontWeight: '800' },
    open: { color: theme.accent, fontWeight: '700' },
    row: { color: theme.text, fontSize: 13, lineHeight: 22 },
    small: { color: theme.quiet, fontSize: 11 },
  });
}
