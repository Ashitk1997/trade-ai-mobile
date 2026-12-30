import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { OwnerCustomerAccess } from '@/components/OwnerCustomerAccess';
import { Chips, Fact, Field, Notice, SectionTitle } from '@/components/OwnerUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { day, inr, ownerFetch, statusLabel, when, type OwnerCustomerDetail, type OwnerPlan, type OwnerPlansPayload } from '@/lib/owner';
import { PLAN_FEATURE_LABELS } from '@/lib/plan-access';

export default function OwnerCustomerScreen() {
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const [d, setD] = useState<OwnerCustomerDetail | null>(null);
  const [plans, setPlans] = useState<OwnerPlan[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banShowMessage, setBanShowMessage] = useState(true);
  const [planId, setPlanId] = useState('');
  const [extendDays, setExtendDays] = useState('');
  const [mt5Limit, setMt5Limit] = useState('');
  const [strategyLimit, setStrategyLimit] = useState('');
  const [addonId, setAddonId] = useState('');
  const [addonDays, setAddonDays] = useState('30');

  const load = useCallback(async () => {
    if (!token || !id) return;
    setError('');
    try {
      const detail = await ownerFetch<OwnerCustomerDetail>(token, `/api/v1/admin/owner/customers/${encodeURIComponent(id)}`);
      setD(detail);
      setPlanId(detail.subscription?.planId ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed.');
    }
  }, [token, id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!token) return;
    void ownerFetch<OwnerPlansPayload>(token, '/api/v1/admin/owner/plans')
      .then((r) => setPlans(r.plans))
      .catch(() => undefined);
  }, [token]);

  async function act(label: string, run: () => Promise<unknown>, done: string) {
    setBusy(label);
    setError('');
    setMessage('');
    try {
      await run();
      setMessage(done);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy('');
    }
  }

  function confirm(title: string, body: string, onYes: () => void) {
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Yes', style: 'destructive', onPress: onYes },
    ]);
  }

  const s = d?.subscription;
  const base = `/api/v1/admin/owner/customers/${encodeURIComponent(id ?? '')}`;
  const noteBody = note.trim() ? { note: note.trim() } : {};
  const planOptions = plans.filter((p) => p.kind === 'plan').map((p) => ({ value: p.id, label: p.active ? p.name : `${p.name} (hidden)` }));
  const addonOptions = plans.filter((p) => p.kind === 'addon').map((p) => ({ value: p.id, label: p.active ? p.name : `${p.name} (hidden)` }));

  return (
    <Screen scroll>
      <Eyebrow>CUSTOMER</Eyebrow>
      <Title>{d?.customer.email ?? '…'}</Title>
      {d ? (
        <Hint>
          Joined {day(d.customer.createdAt)}
          {d.customer.suspended ? ' · BANNED' : ''}
        </Hint>
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}
      {message ? <Notice tone="ok" text={message} /> : null}

      {d ? (
        <>
          <Card>
            <SectionTitle>Subscription</SectionTitle>
            {s ? (
              <>
                <Fact label="Plan">
                  {s.plan.name} ({s.planId}) · {statusLabel(s.status)}
                </Fact>
                <Fact label={s.trial?.active ? 'Market days left' : 'Ends'}>
                  {s.trial?.active ? `${s.trial.marketDaysRemaining ?? 0} of ${s.trial.marketDaysTotal ?? 0}` : day(s.currentPeriodEnd)}
                </Fact>
                <Fact label="Limits">
                  {s.limits.mt5Accounts} MT5 · {s.limits.strategies} strategies
                  {s.usage ? ` (using ${s.usage.brokerAccounts} / ${s.usage.activeStrategies})` : ''}
                </Fact>
                <Fact label="Add-ons">
                  {s.addons.length === 0
                    ? 'none'
                    : s.addons
                        .map((a) => `${a.name} ${a.active ? `until ${day(a.currentPeriodEnd)}` : '(ended)'}${a.source === 'trial' ? ' · trial' : ''}`)
                        .join(' · ')}
                </Fact>
                <Fact label="Features">{s.features.map((f) => PLAN_FEATURE_LABELS[f] ?? f).join(', ') || 'none'}</Fact>
              </>
            ) : (
              <Hint>No subscription yet (created when the customer first opens Billing).</Hint>
            )}
          </Card>

          <Card>
            <SectionTitle>Change subscription</SectionTitle>
            <Field label="Note for the audit log" value={note} onChangeText={setNote} placeholder="e.g. paid cash, goodwill" maxLength={300} />
            {planOptions.length > 0 ? <Chips<string> options={planOptions} value={planId} onChange={setPlanId} /> : null}
            <PrimaryButton
              label="Change plan"
              disabled={!planId || planId === s?.planId || busy !== ''}
              loading={busy === 'plan'}
              onPress={() =>
                void act('plan', () => ownerFetch(token, `${base}/subscription`, { method: 'PATCH', body: { planId, ...noteBody } }), 'Plan changed. Set or extend the end date if needed.')
              }
            />
            <View style={styles.row}>
              <Field placeholder="Days" keyboardType="number-pad" value={extendDays} onChangeText={setExtendDays} />
              <PrimaryButton
                fill
                label="Extend"
                disabled={!(Number(extendDays) > 0) || busy !== ''}
                loading={busy === 'extend'}
                onPress={() =>
                  void act(
                    'extend',
                    () => ownerFetch(token, `${base}/subscription`, { method: 'PATCH', body: { extendDays: Number(extendDays), ...noteBody } }),
                    `Extended by ${extendDays} day(s).`,
                  )
                }
              />
            </View>
            <Text style={styles.small}>{s?.planId === 'starter' ? 'Starter: counts market-open days.' : 'From the current end, or from today if it has ended.'}</Text>
            <View style={styles.row}>
              <Field placeholder={`MT5 (${s?.limits.mt5Accounts ?? '-'})`} keyboardType="number-pad" value={mt5Limit} onChangeText={setMt5Limit} />
              <Field placeholder={`Strategies (${s?.limits.strategies ?? '-'})`} keyboardType="number-pad" value={strategyLimit} onChangeText={setStrategyLimit} />
            </View>
            <PrimaryButton
              label="Set limits (0 = plan default)"
              disabled={(mt5Limit === '' && strategyLimit === '') || busy !== ''}
              loading={busy === 'limits'}
              onPress={() =>
                void act(
                  'limits',
                  () =>
                    ownerFetch(token, `${base}/subscription`, {
                      method: 'PATCH',
                      body: {
                        ...(mt5Limit !== '' ? { mt5AccountLimit: Number(mt5Limit) } : {}),
                        ...(strategyLimit !== '' ? { activeStrategyLimit: Number(strategyLimit) } : {}),
                        ...noteBody,
                      },
                    }),
                  'Limits saved.',
                )
              }
            />
          </Card>

          <Card>
            <SectionTitle>Add-ons</SectionTitle>
            {addonOptions.length > 0 ? <Chips<string> options={addonOptions} value={addonId} onChange={setAddonId} /> : <Hint>No add-ons defined.</Hint>}
            <View style={styles.row}>
              <Field placeholder="Days" keyboardType="number-pad" value={addonDays} onChangeText={setAddonDays} />
              <PrimaryButton
                fill
                label="Give / extend"
                disabled={!addonId || !(Number(addonDays) > 0) || busy !== ''}
                loading={busy === 'addon'}
                onPress={() =>
                  void act('addon', () => ownerFetch(token, `${base}/addons`, { method: 'POST', body: { planId: addonId, days: Number(addonDays), ...noteBody } }), 'Add-on granted.')
                }
              />
            </View>
            {s?.addons
              .filter((a) => a.active)
              .map((a) => (
                <View style={styles.row} key={a.planId}>
                  <Text style={styles.addon}>
                    {a.name} until {day(a.currentPeriodEnd)}
                  </Text>
                  <PrimaryButton
                    variant="danger"
                    label="End now"
                    disabled={busy !== ''}
                    onPress={() =>
                      confirm(`End ${a.name} now?`, 'New automated entries that need it stop. Open positions are not touched.', () =>
                        void act('revoke', () => ownerFetch(token, `${base}/addons/${encodeURIComponent(a.planId)}`, { method: 'DELETE' }), 'Add-on ended.'),
                      )
                    }
                  />
                </View>
              ))}
          </Card>

          <OwnerCustomerAccess customerId={id} />

          <Card>
            <SectionTitle>Account</SectionTitle>
            {d.customer.suspended ? (
              <>
                <Fact label="Banned">{day(d.customer.bannedAt)} · signed out everywhere</Fact>
                {d.customer.banReason ? <Fact label="Reason">{d.customer.banReason}</Fact> : null}
                <Fact label="Blocked message">{d.customer.banShowMessage === false ? 'not shown' : 'shown'}</Fact>
                <PrimaryButton
                  variant="mint"
                  label="Unban"
                  disabled={busy !== ''}
                  loading={busy === 'suspend'}
                  onPress={() =>
                    void act(
                      'suspend',
                      () => ownerFetch(token, `/admin/users/${encodeURIComponent(d.customer.id)}/suspended`, { method: 'PATCH', body: { suspended: false } }),
                      'Customer unbanned. Nothing was switched back on.',
                    )
                  }
                />
              </>
            ) : (
              <>
                <Hint>
                  Ban: no sign-in, signed out of web and app within a minute, every auto trade, alert, Telegram copy and push
                  stopped, and MT5 accounts, Telegram and the India broker disconnected (the India broker once its last open
                  trade has closed). Open trades are left to their SL and target. The plan stays as it is.
                </Hint>
                <Field label="Reason (only you see it)" value={banReason} onChangeText={setBanReason} placeholder="e.g. payment fraud" maxLength={300} />
                <View style={styles.switchRow}>
                  <Text style={styles.switchText}>Show &quot;Your account is blocked. Contact support.&quot; to the user</Text>
                  <Switch value={banShowMessage} onValueChange={setBanShowMessage} />
                </View>
                <PrimaryButton
                  variant="danger"
                  label="Ban customer"
                  disabled={busy !== '' || d.customer.role === 'super_admin'}
                  loading={busy === 'suspend'}
                  onPress={() =>
                    confirm('Ban this customer?', 'They are signed out everywhere and everything they run is stopped.', () =>
                      void act(
                        'suspend',
                        () => ownerFetch(token, `/admin/users/${encodeURIComponent(d.customer.id)}/suspended`, {
                          method: 'PATCH', body: { suspended: true, reason: banReason.trim() || undefined, showMessage: banShowMessage },
                        }),
                        'Customer banned.',
                      ),
                    )
                  }
                />
              </>
            )}
          </Card>

          <Card>
            <SectionTitle>Trading setup</SectionTitle>
            <Fact label="MT5 accounts">
              {d.brokerAccounts.length === 0 ? 'none' : d.brokerAccounts.map((a) => `${a.brokerName} ${a.accountLogin} (${a.connectionStatus})`).join(' · ')}
            </Fact>
            <Fact label="Terminals">
              {d.terminals.length === 0 ? 'none' : d.terminals.map((t) => t.connectionStatus + (t.lastError ? ` – ${t.lastError}` : '')).join(' · ')}
            </Fact>
            <Fact label="Telegram">
              {d.telegram
                ? `${d.telegram.status}${d.telegram.phoneNumberMasked ? ` ${d.telegram.phoneNumberMasked}` : ''}${d.telegram.autoTradeEnabled ? ' · auto-trade ON' : ''}`
                : 'not linked'}
            </Fact>
            <Fact label="Strategy auto-trade sessions on">{d.autoTradeSessionsOn}</Fact>
            <Fact label="Orders needing a check" warn={d.orderIntentsNeedingCheck > 0}>
              {d.orderIntentsNeedingCheck}
            </Fact>
            <Fact label="MRPC this month">{d.mrpcThisMonth ? `${d.mrpcThisMonth.connectedHours} h · ~${d.mrpcThisMonth.estimatedCost}` : '—'}</Fact>
          </Card>

          <Card>
            <SectionTitle>Payments</SectionTitle>
            {d.payments.length === 0 ? (
              <Hint>None</Hint>
            ) : (
              d.payments.map((p) => (
                <Text key={p.id} style={styles.line}>
                  {day(p.createdAt)} · {p.planId}
                  {p.kind === 'addon' ? ' (add-on)' : ''} · {inr(p.amountInr)} · {p.status} · UTR {p.utr}
                </Text>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle>Recent trading actions</SectionTitle>
            {d.recentTradingActions.length === 0 ? (
              <Hint>None</Hint>
            ) : (
              d.recentTradingActions.map((a) => (
                <Text key={a.id} style={[styles.line, a.outcome === 'error' ? styles.bad : null]}>
                  {when(a.createdAt)} · {a.action} · {a.outcome}
                  {a.error ? ` – ${a.error}` : ''}
                </Text>
              ))
            )}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    switchText: { flex: 1, color: theme.text, fontSize: 12, lineHeight: 17 },
    small: { color: theme.quiet, fontSize: 11 },
    addon: { color: theme.text, fontSize: 13, flex: 1 },
    line: { color: theme.muted, fontSize: 12, lineHeight: 18 },
    bad: { color: theme.danger },
  });
}
