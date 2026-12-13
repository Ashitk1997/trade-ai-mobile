import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import { Field, Notice, SectionTitle, Toggle } from '@/components/OwnerUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { ownerFetch, type OwnerPlan, type OwnerPlansPayload } from '@/lib/owner';

export default function OwnerPlansScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [data, setData] = useState<OwnerPlansPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      setData(await ownerFetch<OwnerPlansPayload>(token, '/api/v1/admin/owner/plans'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const label = (key: string) => data?.features.find((f) => f.key === key)?.label ?? key;

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load()}>
      {error ? <Notice tone="error" text={error} /> : null}
      {data ? (
        <Card>
          <Text style={[styles.banner, data.featureAccessEnforced ? styles.on : null]}>
            {data.featureAccessEnforced
              ? 'Plan-based access is ON: customers can use only the features ticked for their plan and active add-ons.'
              : 'Plan-based access is OFF (PLAN_FEATURE_ACCESS): every customer can use every feature.'}
          </Text>
          <Hint>Prices are USD per month. New plans and add-ons are created on the web owner console.</Hint>
        </Card>
      ) : null}

      {data
        ? (['plan', 'addon'] as const).map((kind) => (
            <View key={kind} style={styles.group}>
              <SectionTitle>{kind === 'plan' ? 'Plans' : 'Add-ons'}</SectionTitle>
              {data.plans
                .filter((p) => p.kind === kind)
                .map((p) => (
                  <Card key={p.id}>
                    <View style={styles.head}>
                      <Text style={styles.name}>
                        {p.name} <Text style={styles.id}>{p.id}</Text>
                      </Text>
                      <Text style={[styles.vis, !p.active && styles.hidden]}>{p.active ? 'Visible' : 'Hidden'}</Text>
                    </View>
                    <Text style={styles.meta}>
                      {p.priceMonthlyInr > 0 ? `₹${p.priceMonthlyInr.toLocaleString('en-IN')}/mo` : 'no price'} · {p.customers} customers
                      {kind === 'plan' ? ` · ${p.mt5Accounts} MT5 · ${p.strategies} strategies` : ''}
                    </Text>
                    <Text style={styles.meta}>
                      Features: {p.featureAccess === null ? 'all (not set)' : p.featureAccess.map(label).join(', ') || 'none'}
                    </Text>
                    {editing === p.id ? (
                      <PlanEditor
                        plan={p}
                        features={data.features}
                        onCancel={() => setEditing(null)}
                        onSaved={() => {
                          setEditing(null);
                          void load();
                        }}
                      />
                    ) : (
                      <PrimaryButton variant="ghost" label="Edit" onPress={() => setEditing(p.id)} />
                    )}
                  </Card>
                ))}
            </View>
          ))
        : null}
    </Screen>
  );
}

function PlanEditor({
  plan,
  features,
  onCancel,
  onSaved,
}: {
  plan: OwnerPlan;
  features: OwnerPlansPayload['features'];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [name, setName] = useState(plan.name);
  const [price, setPrice] = useState(String(plan.priceMonthlyInr));
  const [mt5, setMt5] = useState(String(plan.mt5Accounts));
  const [strategies, setStrategies] = useState(String(plan.strategies));
  const [active, setActive] = useState(plan.active);
  const [highlighted, setHighlighted] = useState(Boolean(plan.highlighted));
  const [access, setAccess] = useState<string[]>(plan.featureAccess ?? features.map((f) => f.key));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function save() {
    setError('');
    if (!name.trim()) {
      setError('Name is required.');
      return;
    }
    if (active && !(Number(price) > 0)) {
      setError('Set a price before making it visible to customers.');
      return;
    }
    setBusy(true);
    try {
      await ownerFetch(token, `/api/v1/admin/owner/plans/${encodeURIComponent(plan.id)}`, {
        method: 'PATCH',
        body: {
          name: name.trim(),
          priceMonthlyInr: Number(price),
          ...(plan.kind === 'plan' ? { mt5Accounts: Number(mt5), strategies: Number(strategies), highlighted } : {}),
          active,
          featureAccess: access,
        },
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.editor}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={60} />
      <View style={styles.row}>
        <Field label="Price ₹ / month (before GST)" keyboardType="number-pad" value={price} onChangeText={setPrice} />
        {plan.kind === 'plan' ? <Field label="MT5" keyboardType="number-pad" value={mt5} onChangeText={setMt5} /> : null}
        {plan.kind === 'plan' ? <Field label="Strategies" keyboardType="number-pad" value={strategies} onChangeText={setStrategies} /> : null}
      </View>
      <Toggle label="Visible to customers" on={active} onPress={() => setActive(!active)} />
      {plan.kind === 'plan' ? <Toggle label="Mark as popular" on={highlighted} onPress={() => setHighlighted(!highlighted)} /> : null}
      <SectionTitle>Features</SectionTitle>
      {features.map((f) => (
        <Toggle
          key={f.key}
          label={f.label}
          on={access.includes(f.key)}
          onPress={() => setAccess(access.includes(f.key) ? access.filter((k) => k !== f.key) : [...access, f.key])}
        />
      ))}
      {error ? <Notice tone="error" text={error} /> : null}
      <View style={styles.row}>
        <PrimaryButton fill variant="ghost" label="Cancel" onPress={onCancel} disabled={busy} />
        <PrimaryButton fill label="Save" onPress={() => void save()} loading={busy} />
      </View>
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    banner: { color: theme.muted, fontSize: 13, lineHeight: 19 },
    on: { color: theme.accent },
    group: { gap: 10 },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    name: { color: theme.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
    id: { color: theme.quiet, fontSize: 11, fontWeight: '500' },
    vis: { color: theme.accent, fontSize: 12, fontWeight: '700' },
    hidden: { color: theme.quiet },
    meta: { color: theme.muted, fontSize: 12, lineHeight: 17 },
    editor: { gap: 10, marginTop: 4 },
    row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  });
}
