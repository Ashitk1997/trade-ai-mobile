import { Picker } from '@react-native-picker/picker';
import { StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { TARGET_CHOICES } from '@/lib/ichimoku-options';

/** Target of an India strategy as a dropdown: 1:1 to 1:5, or the strategy's own (0). */
export function TargetField({ value, onChange, label = 'Target' }: { value: number; onChange: (value: number) => void; label?: string }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label} (1:2 = twice the SL distance, in index points)</Text>
      <View style={styles.box}>
        <Picker
          accessibilityLabel={label} selectedValue={value} onValueChange={(next) => onChange(Number(next))}
          style={styles.picker} dropdownIconColor={colors.accent}
        >
          {TARGET_CHOICES.map((one) => <Picker.Item key={one.value} label={one.label} value={one.value} />)}
        </Picker>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    field: { gap: 6 },
    muted: { color: colors.muted, fontSize: 12 },
    box: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.bg, overflow: 'hidden' },
    picker: { color: colors.text },
  });
}
