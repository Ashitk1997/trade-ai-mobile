import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { TrailSettings } from '@/lib/india-auto-trade';

export type TrailInput = { on: boolean; start: string; distance: string; removeTarget: boolean };
export const TRAIL_OFF: TrailInput = { on: false, start: '1', distance: '1', removeTarget: false };
const NUMBER = /^\d+(\.\d+)?$/;

/** The settings to send; nothing when the trailing stop is off. */
export const trailSettings = (input: TrailInput): TrailSettings => (input.on
  ? { trailStartR: Number(input.start), trailDistanceR: Number(input.distance), trailRemoveTarget: input.removeTarget } : {});
/** The trailing stop of an added strategy, for its settings form. */
export const trailInputOf = (row: TrailSettings): TrailInput => (row.trailDistanceR === undefined ? TRAIL_OFF
  : { on: true, start: String(row.trailStartR ?? 0), distance: String(row.trailDistanceR), removeTarget: Boolean(row.trailRemoveTarget) });
/** What to send to change it: nothing when it is the same; `trailDistanceR: null` turns it off. */
export const trailChange = (row: TrailSettings, input: TrailInput): Record<string, unknown> => {
  const now = trailSettings(input);
  const same = now.trailDistanceR === row.trailDistanceR
    && (!input.on || (now.trailStartR === (row.trailStartR ?? 0) && input.removeTarget === Boolean(row.trailRemoveTarget)));
  return same ? {} : input.on ? { ...now } : { trailDistanceR: null };
};
export const trailValid = (input: TrailInput) =>
  !input.on || (NUMBER.test(input.start.trim()) && NUMBER.test(input.distance.trim()) && Number(input.distance) > 0);

/** Optional trailing stop of a strategy. */
export function IndiaTrailFields({ value, onChange }: { value: TrailInput; onChange: (value: TrailInput) => void }) {
  const styles = useThemedStyles(createStyles);
  const set = (change: Partial<TrailInput>) => onChange({ ...value, ...change });
  const chip = (label: string, on: boolean, press: () => void) => (
    <Pressable
      key={label} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={[styles.chip, on && styles.chipOn]} onPress={press}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
  const field = (label: string, text: string, change: (next: string) => void) => (
    <View style={styles.half}>
      <Text style={styles.muted}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} keyboardType="decimal-pad" value={text} onChangeText={change} />
    </View>
  );
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>Trailing SL (R)</Text>
      <View style={styles.row}>
        {chip('Off', !value.on, () => set({ on: false }))}
        {chip('On', value.on, () => set({ on: true }))}
      </View>
      {value.on ? (
        <>
          <Text style={styles.muted}>R = entry to SL. The SL follows the best index price and never moves back.</Text>
          <View style={styles.row}>
            {field('Start at profit (R)', value.start, (start) => set({ start }))}
            {field('Stay behind (R)', value.distance, (distance) => set({ distance }))}
          </View>
          <View style={styles.row}>
            {chip(`${value.removeTarget ? '✓ ' : ''}Remove the target`, value.removeTarget, () => set({ removeTarget: !value.removeTarget }))}
          </View>
          {value.removeTarget ? <Text style={styles.muted}>Only the SL or 3:15 closes the trade.</Text> : null}
        </>
      ) : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    field: { gap: 6 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    half: { flex: 1, gap: 6, minWidth: 120 },
    muted: { color: colors.muted, fontSize: 12 },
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
