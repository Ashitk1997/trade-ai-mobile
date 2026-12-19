import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { TipLabel } from '@/components/InfoTip';
import { SymbolPicker } from '@/components/SymbolPicker';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { incompleteReentrySlRows, type ReentrySlFormRow } from '@/lib/profit-protect-types';

/** Re-entry SL per symbol (same rules as web `reentry-sl-by-symbol.tsx`): Manual trade, Telegram and Fusion. */
export function ReentrySlBySymbol({
  rows,
  onChange,
  disabled,
}: {
  rows: ReentrySlFormRow[];
  onChange: (next: ReentrySlFormRow[]) => void;
  disabled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const patch = (index: number, part: Partial<ReentrySlFormRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...part } : row)));
  return (
    <View style={styles.wrap}>
      <TipLabel k="reSlSymbol" style={styles.title}>Re-entry SL per symbol</TipLabel>
      {rows.map((row, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.symbol}>
            <SymbolPicker
              value={row.symbol}
              onChange={(symbol) => patch(i, { symbol })}
              inputStyle={styles.input}
              placeholder="BTCUSD"
              editable={!disabled}
            />
          </View>
          <TextInput
            style={[styles.input, styles.points]}
            value={row.points}
            editable={!disabled}
            onChangeText={(points) => patch(i, { points })}
            keyboardType="decimal-pad"
            placeholder="Points"
            placeholderTextColor={colors.quiet}
            accessibilityLabel={`Re-entry SL points for ${row.symbol || 'this symbol'}`}
          />
          <Pressable
            disabled={disabled}
            onPress={() => onChange(rows.filter((_, j) => j !== i))}
            hitSlop={8}
            style={styles.remove}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${row.symbol || 'row'}`}
          >
            <Text style={styles.removeText}>✕</Text>
          </Pressable>
        </View>
      ))}
      {rows.length < 30 ? (
        <Pressable
          disabled={disabled}
          onPress={() => onChange([...rows, { symbol: '', points: '' }])}
          style={styles.add}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>+ Add symbol</Text>
        </Pressable>
      ) : null}
      {incompleteReentrySlRows(rows) ? (
        <Text style={styles.warn}>Rows without a symbol or with points of 0 or less are not saved.</Text>
      ) : null}
      <Text style={styles.hint}>
        Points are in price: 5 on XAUUSD = $5.00 away from the entry. Used for profit and AI re-entries. Symbols not
        listed use the general re-entry SL. Keep it at least twice the spread, otherwise the re-entry waits. A re-entry
        after the price comes back past the early-exit level always uses the original SL.
      </Text>
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 8, marginTop: 8, padding: 10, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: theme.line },
    title: { color: theme.text, fontSize: 13 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    symbol: { flex: 1, minWidth: 0 },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: theme.text,
      backgroundColor: theme.bg,
      fontSize: 14,
    },
    points: { width: 88 },
    remove: { paddingVertical: 12, paddingHorizontal: 4 },
    removeText: { color: theme.danger, fontSize: 14, fontWeight: '700' },
    add: { borderWidth: 1, borderColor: theme.line, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    addText: { color: theme.mint, fontSize: 12, fontWeight: '700' },
    warn: { color: theme.danger, fontSize: 11, lineHeight: 16 },
    hint: { color: theme.muted, fontSize: 11, lineHeight: 16 },
  });
}
