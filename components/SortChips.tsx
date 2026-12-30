import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

export type Sort<K extends string> = { key: K; down: boolean };
/** undefined: nothing to compare (no trades, no value); such rows stay at the end in both directions. */
export type SortValue = string | number | undefined;

/** Rows by one value. Equal rows keep their order. The website has the same function (sortable-table.tsx). */
export function sortRows<T>(rows: T[], value: (row: T) => SortValue, down: boolean): T[] {
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
    if (x === y) return 0;
    const order = typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : x < y ? -1 : 1;
    return down ? -order : order;
  });
}

/** Sort choices in one row. First touch: highest first (name: A to Z); touching the chosen one turns it around. */
export function SortChips<K extends string>({ options, sort, onSort }: {
  options: Array<{ key: K; label: string }>; sort: Sort<K>; onSort: (sort: Sort<K>) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Text style={styles.label}>Sort</Text>
      {options.map(({ key, label }) => {
        const on = sort.key === key;
        return (
          <Pressable
            key={key} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={`Sort by ${label}${on ? (sort.down ? ', descending' : ', ascending') : ''}`}
            style={[styles.chip, on && styles.chipOn]} onPress={() => onSort({ key, down: on ? !sort.down : key !== 'name' })}
          >
            <Text style={[styles.text, on && styles.textOn]}>{label}{on ? (sort.down ? ' ↓' : ' ↑') : ''}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: { alignItems: 'center', gap: 6 },
    label: { color: colors.quiet, fontSize: 12 },
    chip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: colors.line },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    text: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    textOn: { color: colors.accent },
  });
}
