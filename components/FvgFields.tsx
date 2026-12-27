import { StyleSheet, Switch, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { FVG_ENTRIES, fvgLocked, type FvgInput } from '@/lib/fvg-options';

/** On/Off for each of the three FVG + IFVG entries. */
export function FvgFields({ value, onChange }: { value: FvgInput; onChange: (value: FvgInput) => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.all}>
      {FVG_ENTRIES.map(({ key, label }) => (
        <View key={key} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Switch
            accessibilityLabel={label} value={value[key]} disabled={fvgLocked(value, key)}
            onValueChange={(on) => onChange({ ...value, [key]: on })}
          />
        </View>
      ))}
      <Text style={styles.note}>At least one entry must stay on.</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    all: { gap: 6 },
    row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    label: { color: colors.text, fontSize: 14 },
    note: { color: colors.muted, fontSize: 12 },
  });
}
