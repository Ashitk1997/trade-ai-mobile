import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import { Chips, Field, Notice } from '@/components/OwnerUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { day, ownerFetch, statusLabel, type OwnerCustomerRow, type OwnerPlansPayload, type Paged } from '@/lib/owner';

type Status = '' | 'trialing' | 'active' | 'past_due' | 'canceled';

export default function OwnerCustomersScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Status>('');
  const [planId, setPlanId] = useState('');
  const [plans, setPlans] = useState<Array<{ value: string; label: string }>>([]);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<OwnerCustomerRow> | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (p: number) => {
      if (!token) return;
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ page: String(p), limit: '25' });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (planId) params.set('planId', planId);
      try {
        setData(await ownerFetch<Paged<OwnerCustomerRow>>(token, `/api/v1/admin/owner/customers?${params}`));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Load failed.');
      } finally {
        setLoading(false);
      }
    },
    [token, search, status, planId],
  );

  useEffect(() => {
    void load(page);
    // Reload when page or chip filters change; search runs on submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, planId]);

  useEffect(() => {
    if (!token) return;
    void ownerFetch<OwnerPlansPayload>(token, '/api/v1/admin/owner/plans')
      .then((r) => setPlans(r.plans.filter((p) => p.kind === 'plan').map((p) => ({ value: p.id, label: p.name }))))
      .catch(() => undefined);
  }, [token]);

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load(page)}>
      <Field
        placeholder="Search email"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        returnKeyType="search"
        onSubmitEditing={() => {
          setPage(1);
          void load(1);
        }}
      />
      <Chips<Status>
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        options={[
          { value: '', label: 'Any status' },
          { value: 'trialing', label: 'Trial' },
          { value: 'active', label: 'Active' },
          { value: 'past_due', label: 'Expired' },
          { value: 'canceled', label: 'Canceled' },
        ]}
      />
      {plans.length > 0 ? (
        <Chips<string>
          value={planId}
          onChange={(v) => {
            setPlanId(v);
            setPage(1);
          }}
          options={[{ value: '', label: 'All plans' }, ...plans]}
        />
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}

      {(data?.items ?? []).map((row) => (
        <Pressable key={row.id} onPress={() => router.push({ pathname: '/(menu)/owner-customer', params: { id: row.id } })}>
          <Card>
            <View style={styles.head}>
              <Text style={styles.email} numberOfLines={1}>
                {row.email}
                {row.role !== 'user' ? ` (${row.role})` : ''}
              </Text>
              <Text style={[styles.status, row.suspended || row.status === 'past_due' ? styles.bad : null]}>
                {row.suspended ? 'Suspended' : statusLabel(row.status)}
              </Text>
            </View>
            <Text style={styles.meta}>
              {row.planId ?? '—'} · ends {day(row.currentPeriodEnd)} · {row.brokerAccounts} MT5
            </Text>
            {row.activeAddons.length > 0 ? (
              <Text style={styles.meta}>Add-ons: {row.activeAddons.map((a) => `${a.planId} (${day(a.currentPeriodEnd)})`).join(', ')}</Text>
            ) : null}
            {row.telegram ? (
              <Text style={styles.meta}>
                Telegram {row.telegram.status}
                {row.telegram.autoTradeEnabled ? ' · auto-trade on' : ''}
              </Text>
            ) : null}
          </Card>
        </Pressable>
      ))}
      {data && data.items.length === 0 ? <Hint>No customers match.</Hint> : null}

      {data && data.pages > 1 ? (
        <View style={styles.pager}>
          <PrimaryButton fill variant="ghost" label="Prev" disabled={data.page <= 1} onPress={() => setPage(data.page - 1)} />
          <Text style={styles.meta}>
            {data.page} / {data.pages} · {data.total}
          </Text>
          <PrimaryButton fill variant="ghost" label="Next" disabled={data.page >= data.pages} onPress={() => setPage(data.page + 1)} />
        </View>
      ) : null}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    email: { color: theme.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
    status: { color: theme.accent, fontSize: 12, fontWeight: '700' },
    bad: { color: theme.danger },
    meta: { color: theme.muted, fontSize: 12, lineHeight: 17 },
    pager: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  });
}
