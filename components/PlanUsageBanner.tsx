import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useBillingUsage } from '@/hooks/useBillingUsage';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';


export function PlanUsageBanner() {
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const { data } = useBillingUsage();

  if (!data?.limits) return null;

  if (data.owner) {
    return (
      <View style={styles.wrap}>
        <View style={styles.head}>
          <Text style={styles.eyebrow}>Owner account</Text>
        </View>
        <Text style={styles.trial}>All features · no plan limits</Text>
      </View>
    );
  }

  const plan = data.plan?.name ?? 'Starter';
  const trial = data.trial;
  const trialActive = Boolean(trial?.active);
  const mt5 = data.usage?.brokerAccounts ?? 0;
  const mt5Max = data.limits.mt5Accounts ?? 0;
  const strat = data.usage?.activeStrategies ?? 0;
  const stratMax = data.limits.strategies ?? 0;
  const pastDue = data.status === 'past_due';

  return (
    <Pressable
      onPress={() => router.push('/(menu)/plan')}
      style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.92 }]}
      accessibilityRole="button"
      accessibilityLabel="Open subscription and billing"
    >
      <View style={styles.head}>
        <Text style={styles.eyebrow}>{plan} plan</Text>
        <Text style={styles.link}>Plan →</Text>
      </View>
      {trialActive ? (
        <Text style={styles.trial}>
          {trial?.phase === 'starter_paid' ? 'Starter' : 'Free trial'} · {trial?.marketDaysRemaining ?? 0} market day
          {(trial?.marketDaysRemaining ?? 0) === 1 ? '' : 's'} left
        </Text>
      ) : pastDue ? (
        <Text style={styles.warn}>Trial or plan ended — tap to upgrade</Text>
      ) : null}
      <View style={styles.meters}>
        <Text style={mt5 >= mt5Max && mt5Max > 0 ? styles.meterWarn : styles.meter}>
          MT5 {mt5}/{mt5Max}
        </Text>
        <Text style={strat >= stratMax && stratMax > 0 ? styles.meterWarn : styles.meter}>
          Strategies {strat}/{stratMax}
        </Text>
      </View>
    </Pressable>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  wrap: {
    backgroundColor: theme.panel,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    padding: 12,
    marginBottom: 4,
    gap: 6,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { color: theme.mint, fontSize: 12, fontWeight: '700' },
  link: { color: theme.muted, fontSize: 12 },
  trial: { color: theme.muted, fontSize: 11 },
  warn: { color: theme.red, fontSize: 11, fontWeight: '600' },
  meters: { flexDirection: 'row', gap: 16 },
  meter: { color: theme.muted, fontSize: 11, fontFamily: 'monospace' },
  meterWarn: { color: theme.red, fontSize: 11, fontFamily: 'monospace', fontWeight: '600' },
  });
}
