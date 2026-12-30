import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Chips, Notice, SectionTitle } from '@/components/OwnerUi';
import { Card, Hint } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { ownerFetch, STRATEGY_MARKETS, type OwnerStrategyRow } from '@/lib/owner';

type Access = { owner: boolean; telegramSettings: boolean; overrides: Array<{ key: string; enabled: boolean }>; strategies: OwnerStrategyRow[] };
type Choice = 'same' | 'on' | 'off';

/** One customer's Telegram switch and strategy exceptions. "Same as all" follows the owner's Strategies screen. */
export function OwnerCustomerAccess({ customerId }: { customerId: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const url = `/api/v1/admin/owner/customers/${encodeURIComponent(customerId)}/access`;
  const [data, setData] = useState<Access | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let live = true;
    ownerFetch<Access>(token, url)
      .then((next) => { if (live) setData(next); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Could not load the access of this customer.'); });
    return () => { live = false; };
  }, [token, url]);

  async function save(body: { telegramSettings?: boolean; overrides?: Access['overrides'] }) {
    setBusy(true);
    setError('');
    try {
      setData(await ownerFetch<Access>(token, url, { method: 'PATCH', body }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  const own = new Map(data?.overrides.map((row) => [row.key, row.enabled]));
  const choose = (key: string, value: Choice) => {
    if (!data || busy) return;
    void save({ overrides: [...data.overrides.filter((row) => row.key !== key), ...(value === 'same' ? [] : [{ key, enabled: value === 'on' }])] });
  };

  return (
    <Card>
      <SectionTitle>Strategies & Telegram</SectionTitle>
      {error ? <Notice tone="error" text={error} /> : null}
      {data?.owner ? <Hint>The platform owner always has every strategy and the Telegram settings.</Hint> : null}
      {data && !data.owner ? (
        <>
          <View style={styles.row}>
            <Text style={styles.name}>Telegram group settings</Text>
            <Switch
              accessibilityLabel="Telegram group settings" value={data.telegramSettings} disabled={busy}
              onValueChange={(telegramSettings) => void save({ telegramSettings })}
              trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={data.telegramSettings ? colors.accent : colors.muted}
            />
          </View>
          <Hint>Off: the customer does not see these settings, and messages to groups already set stop.</Hint>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.row} onPress={() => setOpen(!open)}>
            <Text style={styles.name}>Strategies: {own.size ? `${own.size} set for this customer only` : 'same as all customers'}</Text>
            <Text style={styles.link}>{open ? 'Hide' : 'Change'}</Text>
          </Pressable>
          {open ? STRATEGY_MARKETS.map(([market, label]) => (
            <View key={market} style={styles.list}>
              <Text style={styles.market}>{label}</Text>
              {data.strategies.filter((row) => row.market === market).map((row) => (
                <View key={row.key} style={styles.item}>
                  <Text style={styles.name}>{row.name}</Text>
                  <Chips<Choice>
                    options={[{ value: 'same', label: `Same as all (${row.enabled ? 'on' : 'off'})` }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]}
                    value={own.has(row.key) ? (own.get(row.key) ? 'on' : 'off') : 'same'} onChange={(value) => choose(row.key, value)}
                  />
                </View>
              ))}
            </View>
          )) : null}
        </>
      ) : null}
    </Card>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
    name: { flexShrink: 1, color: theme.text, fontSize: 14 },
    link: { color: theme.accent, fontSize: 13, fontWeight: '700' },
    list: { gap: 12 },
    market: { color: theme.quiet, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' },
    item: { gap: 6 },
  });
}
