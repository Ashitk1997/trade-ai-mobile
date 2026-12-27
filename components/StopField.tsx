import { Picker } from '@react-native-picker/picker';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { levelsNote, STOP_CHOICES } from '@/lib/ichimoku-options';

/** SL of an India strategy: its own (''), index points from the list, or typed. The note shows them as option premium. */
export function StopField({ value, onChange, label = 'SL', targetR = 0 }: {
  value: string; onChange: (value: string) => void; label?: string; targetR?: number;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [custom, setCustom] = useState(() => value !== '' && !STOP_CHOICES.includes(Number(value)));
  const note = levelsNote(value, targetR);
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label} (index points from the entry)</Text>
      <View style={styles.box}>
        <Picker
          accessibilityLabel={label} selectedValue={custom ? 'custom' : value} dropdownIconColor={colors.accent} style={styles.picker}
          onValueChange={(picked) => {
            const next = String(picked);
            setCustom(next === 'custom');
            // Nothing typed yet: the native picker may repeat 'custom', which must not clear the number.
            if (next !== 'custom') onChange(next);
          }}
        >
          <Picker.Item label="Strategy default" value="" />
          {STOP_CHOICES.map((points) => <Picker.Item key={points} label={`${points} points`} value={String(points)} />)}
          <Picker.Item label="Custom" value="custom" />
        </Picker>
      </View>
      {custom ? (
        <TextInput
          accessibilityLabel={`${label}: index points`} style={styles.input} keyboardType="decimal-pad" placeholder="Index points (empty: strategy default)"
          placeholderTextColor={colors.muted} value={value} onChangeText={onChange}
        />
      ) : null}
      {note ? <Text style={styles.muted}>{note}</Text> : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    field: { gap: 6 },
    muted: { color: colors.muted, fontSize: 12 },
    box: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.bg, overflow: 'hidden' },
    picker: { color: colors.text },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
  });
}
