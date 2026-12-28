import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { Card, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { indiaFetch, type OrderTestResult } from '@/lib/india-auto-trade';

/** Sends one real order far below the market and cancels it, to see whether live orders reach the broker. */
export function IndiaOrderTest({ underlyings, brokerName, token, busy }: {
  underlyings: string[]; brokerName: string; token: string; busy: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const [underlying, setUnderlying] = useState(underlyings[0] ?? 'NIFTY');
  const [optionType, setOptionType] = useState('CE');
  const [confirm, setConfirm] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<OrderTestResult | null>(null);
  const [error, setError] = useState('');

  async function run() {
    setConfirm(false);
    setRunning(true);
    setResult(null);
    setError('');
    try {
      setResult(await indiaFetch<OrderTestResult>('account/test-order', token, 'POST', { underlying, optionType, confirm: true }));
    } catch (failure) {
      setError(`${failure instanceof Error ? failure.message : 'The test failed.'} If the order may have been sent, check the order book in ${brokerName}.`);
    } finally {
      setRunning(false);
    }
  }

  const chips = (options: string[], value: string, onChange: (value: string) => void) => (
    <View style={styles.chips}>
      {options.map((one) => (
        <Pressable
          key={one} accessibilityRole="button" accessibilityState={{ selected: one === value }} disabled={running}
          style={[styles.chip, one === value && styles.chipOn]} onPress={() => onChange(one)}
        >
          <Text style={[styles.chipText, one === value && styles.chipTextOn]}>{one}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Card>
      <Text style={styles.title}>Test order</Text>
      <Text style={styles.muted}>
        Checks whether orders reach {brokerName}. It sends one real buy order for 1 lot, about 15% below the market price so that it should not be
        filled, and cancels it within seconds. {brokerName} needs enough free funds for that lot. Works while the market is open.
      </Text>
      {chips(underlyings, underlying, setUnderlying)}
      {chips(['CE', 'PE'], optionType, setOptionType)}
      <PrimaryButton label="Send test order" loading={running} disabled={busy || running} onPress={() => setConfirm(true)} />
      <View accessibilityLiveRegion="polite" style={styles.steps}>
        {error ? <Text style={styles.bad}>{error}</Text> : null}
        {result ? (
          <Text style={[styles.title, result.ok ? styles.good : styles.bad]}>
            {result.ok ? `Orders reach ${brokerName}.` : result.attention ? `Check ${brokerName} now.` : 'The test stopped here:'}
          </Text>
        ) : null}
        {result?.steps.map((step) => (
          <Text key={step.name} style={styles.muted}>
            <Text style={step.ok ? styles.good : styles.bad}>{step.ok ? '✓' : '✗'} {step.name}: </Text>{step.detail}
          </Text>
        ))}
      </View>
      <ConfirmActionModal
        visible={confirm}
        title={`Send a test order to ${brokerName}?`}
        message={`One real buy order: 1 lot ${underlying} ${optionType}, at the money, about 15% below the market price. It is cancelled within seconds. If the price falls that far in that moment, the option is bought and you have to sell it in ${brokerName}.`}
        confirmLabel="Send test order"
        onClose={() => setConfirm(false)}
        onConfirm={() => void run()}
      />
    </Card>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    title: { color: colors.text, fontSize: 15, fontWeight: '600' },
    muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
    good: { color: colors.accent },
    bad: { color: colors.danger },
    steps: { gap: 6 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20 },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    chipText: { color: colors.muted, fontSize: 13 },
    chipTextOn: { color: colors.accent, fontWeight: '600' },
  });
}
