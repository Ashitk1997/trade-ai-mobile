import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import { ManualPaymentModal } from '@/components/ManualPaymentModal';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import {
  formatInr,
  formatInvoiceDate,
  invoiceMethodLabel,
  LEGACY_PLAN_IDS,
  type BillingInvoice,
  type BillingPlan,
  type BillingSubscriptionResponse,
  type BillingUsageResponse,
  type GatewayCheckoutResponse,
  type ManualPaymentRow,
  type PaymentMode,
} from '@/lib/billing';
import { invalidatePlanAccess, isPlanFeature, PLAN_FEATURE_LABELS } from '@/lib/plan-access';

export default function PlanScreen() {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const { feature } = useLocalSearchParams<{ feature?: string }>();
  const wantedFeature = isPlanFeature(feature) ? feature : null;
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [addons, setAddons] = useState<BillingPlan[]>([]);
  const [subscription, setSubscription] = useState<BillingSubscriptionResponse | null>(null);
  const [usage, setUsage] = useState<BillingUsageResponse | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode | null>(null);
  const [mine, setMine] = useState<ManualPaymentRow[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [manualPlan, setManualPlan] = useState<{ id: string; name: string } | null>(null);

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
      const [addonRows, sub, invoiceRows] = await Promise.all([
        apiFetch<BillingPlan[]>('/billing/addons', { token, skipLoader: true }).catch(() => []),
        apiFetch<BillingSubscriptionResponse>('/billing/subscription', { token, skipLoader: true }).catch(() => null),
        apiFetch<BillingInvoice[]>('/billing/invoices', { token, skipLoader: true }).catch(() => []),
      ]);
      setInvoices(Array.isArray(invoiceRows) ? invoiceRows : []);
      setAddons(Array.isArray(addonRows) ? addonRows : []);
      setSubscription(sub);
      invalidatePlanAccess();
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

  async function selectPlan(planId: string) {
    if (!token) return;
    // Manual UPI sells every plan; card gateways sell only the original three.
    if (gateway === 'manual' || !LEGACY_PLAN_IDS.includes(planId)) {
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
        New accounts start on a free plan (market-open days only). Choose a paid plan below to keep trading.
      </Hint>

      <PlanUsageBanner />

      {wantedFeature ? (
        <Card>
          <Text style={styles.lock}>🔒 {PLAN_FEATURE_LABELS[wantedFeature]} is not in your current plan.</Text>
          <Text style={styles.hintSmall}>Choose a plan or add-on below that includes it.</Text>
        </Card>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Card>
        <Text style={styles.planName}>{usage?.owner ? 'Owner account' : (usage?.plan?.name ?? '—')}</Text>
        {usage?.owner ? (
          <Text style={styles.meta}>Every feature is open; no plan, trial or limit applies.</Text>
        ) : (
          <Text style={styles.meta}>Status: {usage?.status ?? '…'}</Text>
        )}
        {usage?.owner ? null : trialActive ? (
          <Text style={styles.meta}>
            {trial?.phase === 'starter_paid' ? 'Starter period' : 'Free trial'}: {trial?.marketDaysRemaining ?? 0}{' '}
            market day{(trial?.marketDaysRemaining ?? 0) === 1 ? '' : 's'} left (Sat–Sun excluded)
          </Text>
        ) : usage?.status === 'past_due' ? (
          <Text style={styles.warn}>Plan or trial ended — choose a paid plan below.</Text>
        ) : usage?.currentPeriodEnd ? (
          <Text style={styles.meta}>Renews: {new Date(usage.currentPeriodEnd).toLocaleDateString()}</Text>
        ) : null}
        {(subscription?.addons ?? [])
          .filter((a) => a.active)
          .map((a) => (
            <Text key={a.planId} style={styles.meta}>
              + {a.name}
              {a.source === 'trial' ? ' (free trial)' : ''} until {new Date(a.currentPeriodEnd).toLocaleString()}
            </Text>
          ))}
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

      {addons.length > 0 ? <Text style={styles.section}>Add-ons</Text> : null}
      {addons.map((addon) => {
        const owned = (subscription?.addons ?? []).find((a) => a.planId === addon.id && a.active);
        return (
          <Card key={addon.id}>
            <Text style={styles.cardTitle}>{addon.name}</Text>
            <Text style={styles.price}>
              ${addon.priceMonthlyUsd}
              <Text style={styles.per}> / month</Text>
            </Text>
            {addon.features.map((f) => (
              <Text key={f} style={styles.feature}>
                · {f}
              </Text>
            ))}
            {owned ? (
              <Text style={styles.pending}>
                Active until {new Date(owned.currentPeriodEnd).toLocaleDateString()}
                {owned.source === 'trial' ? ' (trial)' : ''}
              </Text>
            ) : null}
            <PrimaryButton
              label={gateway !== 'manual' ? 'UPI payments only' : owned ? 'Extend 1 month (UPI)' : 'Add with UPI'}
              onPress={() => setManualPlan({ id: addon.id, name: addon.name })}
              disabled={gateway !== 'manual' || Boolean(pending)}
            />
          </Card>
        );
      })}

      <Text style={styles.section}>Invoices & receipts</Text>
      <Card>
        {invoices.length === 0 ? (
          <Text style={styles.hintSmall}>No invoices yet. One is created automatically when a payment is approved.</Text>
        ) : (
          invoices.map((inv) => (
            <Pressable
              key={inv.id}
              style={styles.listRow}
              onPress={() => router.push({ pathname: '/(menu)/invoice', params: { id: inv.id } })}
            >
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>{inv.invoiceNo}</Text>
                <Text style={styles.listSub}>
                  {formatInvoiceDate(inv.issuedAt)} · {inv.description}
                </Text>
              </View>
              <View style={styles.listEnd}>
                <Text style={styles.listAmount}>{formatInr(inv.amountInr)}</Text>
                <Text style={styles.listSub}>{invoiceMethodLabel(inv)} ›</Text>
              </View>
            </Pressable>
          ))
        )}
      </Card>

      <Text style={styles.section}>Payment history</Text>
      <Card>
        {mine.length === 0 ? (
          <Text style={styles.hintSmall}>No UPI payments submitted yet.</Text>
        ) : (
          mine.map((p) => (
            <View key={p.id} style={styles.listRow}>
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>
                  {p.planId.toUpperCase()}
                  {p.kind === 'addon' ? ' (add-on)' : ''}
                </Text>
                <Text style={styles.listSub}>
                  {formatInvoiceDate(p.createdAt)} · UTR {p.utr}
                </Text>
                {p.status === 'rejected' && p.reviewNote ? <Text style={styles.warnSmall}>{p.reviewNote}</Text> : null}
              </View>
              <View style={styles.listEnd}>
                <Text style={styles.listAmount}>{p.amountInr ? formatInr(p.amountInr) : '—'}</Text>
                <Text style={p.status === 'approved' ? styles.ok : p.status === 'rejected' ? styles.warnSmall : styles.listSub}>
                  {p.status === 'pending' ? 'Under review' : p.status === 'approved' ? 'Approved' : p.status === 'rejected' ? 'Rejected' : p.status}
                </Text>
              </View>
            </View>
          ))
        )}
      </Card>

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
  lock: { color: theme.text, fontSize: 14, fontWeight: '700' },
  section: { color: theme.text, fontSize: 16, fontWeight: '700', marginTop: 6 },
  listRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line },
  listMain: { flex: 1 },
  listEnd: { alignItems: 'flex-end' },
  listTitle: { color: theme.text, fontSize: 13, fontWeight: '600' },
  listSub: { color: theme.muted, fontSize: 11, marginTop: 2 },
  listAmount: { color: theme.text, fontSize: 13, fontWeight: '700' },
  ok: { color: theme.accent, fontSize: 11, marginTop: 2 },
  warnSmall: { color: theme.danger, fontSize: 11, marginTop: 2 },
  });
}
