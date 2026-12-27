import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { IchimokuInput } from '@/lib/ichimoku-options';

/** 0 to 50 trades a day and an SL of 0 to 5% of the index; 0 = no limit. */
export const ichimokuValid = (value: IchimokuInput) => /^\d+$/.test(value.maxTradesPerDay.trim()) && Number(value.maxTradesPerDay) <= 50
  && /^\d+(\.\d+)?$/.test(value.maxStopPercent.trim()) && Number(value.maxStopPercent) <= 5;

/** The Ichimoku Cloud settings. `options`: India, where BUY is a CE and SELL a PE. */
export function IchimokuFields({ value, onChange, options = false }: {
  value: IchimokuInput; onChange: (value: IchimokuInput) => void; options?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const set = (change: Partial<IchimokuInput>) => onChange({ ...value, ...change });
  const choice = <T,>(label: string, now: T, choices: { value: T; label: string }[], pick: (next: T) => void) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {choices.map((one) => (
          <Pressable
            key={one.label} accessibilityRole="button" accessibilityLabel={`${label}: ${one.label}`}
            accessibilityState={{ selected: one.value === now }}
            style={[styles.chip, one.value === now && styles.chipOn]} onPress={() => pick(one.value)}
          >
            <Text style={[styles.chipText, one.value === now && styles.chipTextOn]}>{one.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
  return (
    <View style={styles.all}>
      {choice<IchimokuInput['tradeSide']>('Side', value.tradeSide, [
        { value: 'BOTH', label: 'BUY and SELL' },
        { value: 'BUY', label: options ? 'BUY only (CE)' : 'BUY only' },
        { value: 'SELL', label: options ? 'SELL only (PE)' : 'SELL only' },
      ], (tradeSide) => set({ tradeSide }))}
      {options ? (
        <View style={styles.field}>
          <Text style={styles.label}>Max SL, % of the index (0 = no limit, up to 5). 0.2% is about 50 points of NIFTY.</Text>
          <TextInput
            accessibilityLabel="Max SL, percent of the index" style={styles.input} keyboardType="decimal-pad"
            value={value.maxStopPercent} onChangeText={(maxStopPercent) => set({ maxStopPercent })}
          />
        </View>
      ) : null}
      <View style={styles.field}>
        <Text style={styles.label}>Max trades a day (0 = no limit, up to 50)</Text>
        <TextInput
          accessibilityLabel="Max trades a day" style={styles.input} keyboardType="number-pad"
          value={value.maxTradesPerDay} onChangeText={(maxTradesPerDay) => set({ maxTradesPerDay })}
        />
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    all: { gap: 10 },
    field: { gap: 6 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    label: { color: colors.muted, fontSize: 12 },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
    chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20 },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    chipText: { color: colors.muted, fontSize: 13 },
    chipTextOn: { color: colors.accent, fontWeight: '600' },
  });
}
