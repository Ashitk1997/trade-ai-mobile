import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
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
import { payWithRazorpay } from '@/lib/razorpay-checkout';
import { GST_STATES, gstBuyerProblem, loadGstBuyer, saveGstBuyer, type GstBuyer } from '@/lib/gst';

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
  const [notice, setNotice] = useState('');
  const [gstBuyer, setGstBuyer] = useState<GstBuyer>({ stateCode: '', gstin: '' });

  useEffect(() => {
    void loadGstBuyer().then(setGstBuyer);
  }, []);

  function updateGstBuyer(next: GstBuyer) {
    setGstBuyer(next);
    saveGstBuyer(next);
  }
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
  const gstOn = Boolean(paymentMode?.gst?.enabled);
  const gstSuffix = gstOn ? ` + ${paymentMode?.gst?.ratePercent ?? 18}% GST` : '';

  /** While GST is on the API needs the buyer's state; check it before any payment starts. */
  function gstReady(): boolean {
    if (!gstOn) return true;
    const problem = gstBuyerProblem(gstBuyer);
    if (problem) {
      setError(problem);
      return false;
    }
    return true;
  }

  async function buyWithRazorpay(planId: string) {
    if (!token) return;
    setError('');
    setNotice('');
    if (!gstReady()) return;
    setBusy(planId);
    try {
      const outcome = await payWithRazorpay(token, planId, gstOn ? gstBuyer : null);
      if (outcome.status === 'paid') {
        setNotice(outcome.message);
      } else if (outcome.status === 'cancelled') {
        setError('Payment cancelled. Your plan was not changed.');
      } else {
        setError(outcome.message);
      }
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the payment.');
    } finally {
      setBusy('');
    }
  }

  async function selectPlan(planId: string) {
    if (!token) return;
    // Razorpay sells every priced plan and add-on, through the in-app browser.
    if (gateway === 'razorpay') {
      await buyWithRazorpay(planId);
      return;
    }
    // Manual UPI sells every plan; card gateways sell only the original three.
    if (gateway === 'manual' || !LEGACY_PLAN_IDS.includes(planId)) {
      if (!gstReady()) return;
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
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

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
        {(subscription?.addons ?? [])
          .filter((a) => a.paused)
          .map((a) => (
            <Text key={`${a.planId}-paused`} style={styles.meta}>
              + {a.name} paused · {a.pausedDaysLeft} day(s) left, resumes when your plan is active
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

      {gstOn && !usage?.owner ? (
        <Card>
          <Text style={styles.cardTitle}>GST details</Text>
          <Text style={styles.hintSmall}>
            Prices are before GST. {paymentMode?.gst?.ratePercent}% GST is added at checkout; your state decides CGST + SGST
            or IGST. Add your GSTIN for a business (B2B) invoice.
          </Text>
          <Text style={styles.label}>Your state</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={gstBuyer.stateCode}
              onValueChange={(v) => updateGstBuyer({ ...gstBuyer, stateCode: String(v) })}
              style={styles.picker}
            >
              <Picker.Item label="Select state" value="" />
              {GST_STATES.map((s) => (
                <Picker.Item key={s.code} label={s.name} value={s.code} />
              ))}
            </Picker>
          </View>
          <Text style={styles.label}>GSTIN (optional)</Text>
          <TextInput
            style={styles.input}
            value={gstBuyer.gstin}
            autoCapitalize="characters"
            maxLength={15}
            placeholder="For a B2B invoice"
            placeholderTextColor="#6b7a76"
            onChangeText={(text) => {
              const gstin = text.toUpperCase();
              const code = gstin.slice(0, 2);
              updateGstBuyer({ gstin, stateCode: GST_STATES.some((s) => s.code === code) ? code : gstBuyer.stateCode });
            }}
          />
        </Card>
      ) : null}

      {plans.map((plan) => (
        <Card key={plan.id}>
          {plan.highlighted ? <Text style={styles.ribbon}>Popular</Text> : null}
          <Text style={styles.cardTitle}>{plan.name}</Text>
          <Text style={styles.price}>
            ₹{plan.priceMonthlyInr.toLocaleString('en-IN')}
            <Text style={styles.per}>
              {plan.periodType === 'market_days' ? ` / ${plan.marketDaysInPeriod ?? 10} market days` : ' / month'}
              {gstSuffix}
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
            label={
              currentId === plan.id
                ? 'Current plan'
                : plan.priceMonthlyInr === 0
                  ? 'Included'
                  : gateway === 'razorpay'
                    ? `Pay for ${plan.name}`
                    : `Choose ${plan.name}`
            }
            onPress={() => void selectPlan(plan.id)}
            disabled={busy === plan.id || currentId === plan.id || Boolean(pending && plan.id !== 'starter')}
            loading={busy === plan.id}
          />
        </Card>
      ))}

      {addons.length > 0 ? <Text style={styles.section}>Add-ons</Text> : null}
      {addons.length > 0 && subscription && !subscription.planActive ? (
        <Text style={styles.hintSmall}>
          Add-ons work only with an active paid plan (the free trial does not count). Choose a plan above first.
        </Text>
      ) : null}
      {addons.map((addon) => {
        const owned = (subscription?.addons ?? []).find((a) => a.planId === addon.id && a.active);
        const paused = (subscription?.addons ?? []).find((a) => a.planId === addon.id && a.paused);
        const needsPlan = Boolean(subscription) && !subscription?.planActive;
        return (
          <Card key={addon.id}>
            <Text style={styles.cardTitle}>{addon.name}</Text>
            <Text style={styles.price}>
              ₹{addon.priceMonthlyInr.toLocaleString('en-IN')}
              <Text style={styles.per}> / month{gstSuffix}</Text>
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
            {paused ? <Text style={styles.pending}>Paused · {paused.pausedDaysLeft} day(s) left</Text> : null}
            {needsPlan ? (
              <PrimaryButton label="Needs a paid plan" onPress={() => undefined} disabled />
            ) : gateway === 'razorpay' ? (
              <PrimaryButton
                label={owned || paused ? 'Extend 1 month' : 'Add now'}
                onPress={() => void buyWithRazorpay(addon.id)}
                disabled={busy === addon.id || Boolean(pending)}
                loading={busy === addon.id}
              />
            ) : (
              <PrimaryButton
                label={gateway !== 'manual' ? 'UPI payments only' : owned || paused ? 'Extend 1 month (UPI)' : 'Add with UPI'}
                onPress={() => gstReady() && setManualPlan({ id: addon.id, name: addon.name })}
                disabled={gateway !== 'manual' || Boolean(pending)}
              />
            )}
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
        gstBuyer={gstOn ? gstBuyer : null}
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
  notice: { color: theme.mint, marginBottom: 8, fontWeight: '600' },
  label: { color: theme.muted, fontSize: 12, marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 14,
  },
  pickerWrap: { borderWidth: 1, borderColor: theme.line, borderRadius: 8, overflow: 'hidden' },
  picker: { color: theme.text },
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
