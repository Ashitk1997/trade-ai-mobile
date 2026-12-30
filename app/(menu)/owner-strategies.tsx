import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Notice, SectionTitle } from '@/components/OwnerUi';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { ownerFetch, STRATEGY_MARKETS, type OwnerStrategyRow } from '@/lib/owner';

const URL = '/api/v1/admin/owner/strategies';

/** The owner's list for all customers: a strategy switched off here is hidden and refused for everybody without an exception. */
export default function OwnerStrategiesScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token, user } = useAuth();
  const [saved, setSaved] = useState<OwnerStrategyRow[]>([]);
  const [rows, setRows] = useState<OwnerStrategyRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const take = (strategies: OwnerStrategyRow[]) => {
    setSaved(strategies);
    setRows(strategies);
  };
  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      take((await ownerFetch<{ strategies: OwnerStrategyRow[] }>(token, URL)).strategies);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the strategies.');
    } finally {
      setLoading(false);
    }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  if (user?.role !== 'super_admin') return <Screen><Notice tone="error" text="Super admin access is required." /></Screen>;

  const before = new Map(saved.map((row) => [row.key, row.enabled]));
  const changed = rows.filter((row) => before.get(row.key) !== row.enabled).length;
  const text = query.trim().toLowerCase();

  async function save() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      take((await ownerFetch<{ strategies: OwnerStrategyRow[] }>(token, URL, {
        method: 'PUT', body: { disabled: rows.filter((row) => !row.enabled).map((row) => row.key) },
      })).strategies);
      setMessage('Saved. Customers see the change within a minute.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load()}>
      <Hint>A strategy that is off is hidden from customers and gives no new alerts or trades. Trades already open are managed to their exit. To make an exception for one customer, open that customer.</Hint>
      {error ? <Notice tone="error" text={error} /> : null}
      {message ? <Notice tone="ok" text={message} /> : null}
      <TextInput
        style={styles.input} value={query} onChangeText={setQuery} placeholder="Search strategies" placeholderTextColor={colors.quiet}
        autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search strategies"
      />
      <PrimaryButton label={changed ? `Save ${changed} ${changed === 1 ? 'change' : 'changes'}` : 'Save changes'} disabled={!changed || busy} loading={busy} onPress={() => void save()} />
      {STRATEGY_MARKETS.map(([market, label]) => {
        const all = rows.filter((row) => row.market === market);
        return (
          <Card key={market}>
            <SectionTitle>{`${label} · ${all.filter((row) => row.enabled).length} of ${all.length} on`}</SectionTitle>
            {all.filter((row) => !text || `${row.name} ${row.code}`.toLowerCase().includes(text)).map((row) => (
              <View key={row.key} style={styles.row}>
                <Text style={styles.name}>{row.name}</Text>
                <Switch
                  accessibilityLabel={`${row.name} for customers`} value={row.enabled} disabled={busy}
                  onValueChange={(enabled) => { setMessage(''); setRows(rows.map((one) => (one.key === row.key ? { ...one, enabled } : one))); }}
                  trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={row.enabled ? colors.accent : colors.muted}
                />
              </View>
            ))}
          </Card>
        );
      })}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    input: { minHeight: 42, borderWidth: 1, borderColor: theme.line, borderRadius: 8, paddingHorizontal: 10, color: theme.text, backgroundColor: theme.panel, fontSize: 14 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
    name: { flex: 1, color: theme.text, fontSize: 14 },
  });
}
