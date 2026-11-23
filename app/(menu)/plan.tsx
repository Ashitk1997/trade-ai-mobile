import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import { ManualPaymentModal } from '@/components/ManualPaymentModal';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import type {
  BillingPlan,
  BillingUsageResponse,
  GatewayCheckoutResponse,
  ManualPaymentRow,
  PaymentMode,
  SubscriptionPlanId,
} from '@/lib/billing';

export default function PlanScreen() {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [usage, setUsage] = useState<BillingUsageResponse | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode | null>(null);
  const [mine, setMine] = useState<ManualPaymentRow[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [manualPlan, setManualPlan] = useState<{ id: SubscriptionPlanId; name: string } | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const [planRows, usageRow, mode, myRows] = await Promise.all([
        apiFetch<BillingPlan[]>('/billing/plans', { token }),
        apiFetch<BillingUsageResponse>('/billing/usage', { token }),
        apiFetch<PaymentMode>('/billing/payment-mode', { token, skipLoader: true }),
        apiFetch<ManualPaymentRow[]>('/billing/manual-payment/mine', { token, skipLoader: true }).catch(() => []),
      ]);
      setPlans(planRows);
      setUsage(usageRow);
      setPaymentMode(mode);
      setMine(Array.isArray(myRows) ? myRows : []);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load billing.');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const gateway = paymentMode?.activeGateway ?? paymentMode?.mode ?? 'manual';
  const currentId = usage?.planId ?? 'starter';
  const pending = mine.find((r) => r.status === 'pending');

  async function selectPlan(planId: SubscriptionPlanId) {
    if (!token) return;
    if (gateway === 'manual') {
      const plan = plans.find((p) => p.id === planId);
      setManualPlan({ id: planId, name: plan?.name ?? planId });
      return;
    }
    if (planId === 'starter' && gateway === 'catalog') {
      setBusy(planId);
      try {
        await apiFetch('/billing/subscription', {
          method: 'POST',
          token,
          body: JSON.stringify({ planId }),
        });
        await load();
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Plan update failed.');
      } finally {
        setBusy('');
      }
      return;
    }
    setBusy(planId);
    setError('');
    try {
      const result = await apiFetch<GatewayCheckoutResponse>('/billing/gateway/checkout', {
        method: 'POST',
        token,
        body: JSON.stringify({ planId }),
      });
      if (result.status === 'manual_required') {
        const plan = plans.find((p) => p.id === planId);
        setManualPlan({ id: planId, name: plan?.name ?? planId });
        return;
      }
      if (result.status === 'redirect' && result.url) {
        await WebBrowser.openBrowserAsync(result.url);
        return;
      }
      if (result.message) setError(result.message);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Checkout failed.');
    } finally {
      setBusy('');
    }
  }

  const trial = usage?.trial;
  const trialActive = Boolean(trial?.active);

  return (
    <Screen scroll>
      <Eyebrow>TRADE NEXUS AI</Eyebrow>
      <Title>Plan & billing</Title>
      <Hint>
        Free trial: 1 account · 1 strategy (market days). Starter $50 · Pro $100/mo · Nexus $250/mo.
      </Hint>

      <PlanUsageBanner />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Card>
        <Text style={styles.planName}>{usage?.plan?.name ?? '—'}</Text>
        <Text style={styles.meta}>Status: {usage?.status ?? '…'}</Text>
        {trialActive ? (
          <Text style={styles.meta}>
            {trial?.phase === 'starter_paid' ? 'Starter period' : 'Free trial'}: {trial?.marketDaysRemaining ?? 0}{' '}
            market day{(trial?.marketDaysRemaining ?? 0) === 1 ? '' : 's'} left (Sat–Sun excluded)
          </Text>
        ) : usage?.status === 'past_due' ? (
          <Text style={styles.warn}>Plan or trial ended — choose a paid plan below.</Text>
        ) : usage?.currentPeriodEnd ? (
          <Text style={styles.meta}>Renews: {new Date(usage.currentPeriodEnd).toLocaleDateString()}</Text>
        ) : null}
        {pending ? (
          <Text style={styles.pending}>
            Pending UPI · {pending.planId.toUpperCase()} · UTR {pending.utr}
          </Text>
        ) : null}
        <Text style={styles.mode}>Payment: {gateway}</Text>
        {paymentMode?.note ? <Text style={styles.hintSmall}>{paymentMode.note}</Text> : null}
      </Card>

      {plans.map((plan) => (
        <Card key={plan.id}>
          {plan.highlighted ? <Text style={styles.ribbon}>Popular</Text> : null}
          <Text style={styles.cardTitle}>{plan.name}</Text>
          <Text style={styles.price}>
            ${plan.priceMonthlyUsd}
            <Text style={styles.per}>
              {plan.periodType === 'market_days' ? ` / ${plan.marketDaysInPeriod ?? 10} market days` : ' / month'}
            </Text>
          </Text>
          <Text style={styles.limits}>
            {plan.mt5Accounts} MT5 · {plan.strategies} strategies
          </Text>
          {plan.features.slice(0, 3).map((f) => (
            <Text key={f} style={styles.feature}>
              · {f}
            </Text>
          ))}
          <PrimaryButton
            label={currentId === plan.id ? 'Current plan' : plan.priceMonthlyUsd === 0 ? 'Included' : `Choose ${plan.name}`}
            onPress={() => void selectPlan(plan.id)}
            disabled={busy === plan.id || currentId === plan.id || Boolean(pending && plan.id !== 'starter')}
            loading={busy === plan.id}
          />
        </Card>
      ))}

      <ManualPaymentModal
        visible={Boolean(manualPlan)}
        planId={manualPlan?.id ?? 'pro'}
        planName={manualPlan?.name ?? 'Plan'}
        onClose={() => setManualPlan(null)}
        onSubmitted={() => void load()}
      />
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  planName: { color: theme.mint, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  meta: { color: theme.muted, fontSize: 13, marginBottom: 4 },
  warn: { color: theme.red, fontSize: 13, marginBottom: 4 },
  pending: { color: theme.mint, fontSize: 12, marginTop: 6 },
  mode: { color: theme.quiet, fontSize: 11, marginTop: 8 },
  hintSmall: { color: theme.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  error: { color: theme.red, marginBottom: 8 },
  ribbon: { color: theme.mint, fontSize: 10, fontWeight: '700', marginBottom: 4 },
  cardTitle: { color: theme.text, fontSize: 16, fontWeight: '700' },
  price: { color: theme.text, fontSize: 22, fontWeight: '700' },
  per: { color: theme.muted, fontSize: 14, fontWeight: '500' },
  limits: { color: theme.muted, fontSize: 12 },
  feature: { color: theme.muted, fontSize: 11, lineHeight: 16 },
  });
}
