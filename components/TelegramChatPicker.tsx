import { Picker } from '@react-native-picker/picker';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

export type TelegramChat = { chatId: string; title: string };
const OTHER = '__other__';

/** One of the user's Telegram groups, `emptyLabel` for none, or a typed chat ID. A saved ID not in the list stays. */
export function ChatPicker({ value, onChange, groups, emptyLabel, label }: {
  value: string; onChange: (value: string) => void; groups: TelegramChat[]; emptyLabel: string; label: string;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [typing, setTyping] = useState(false);
  const known = !value || groups.some((g) => g.chatId === value);
  return (
    <View style={styles.field}>
      <View style={styles.pickerWrap}>
        <Picker
          accessibilityLabel={label}
          selectedValue={typing ? OTHER : value}
          onValueChange={(next) => {
            const v = String(next);
            setTyping(v === OTHER);
            if (v !== OTHER) onChange(v);
          }}
          dropdownIconColor={colors.accent}
          style={{ color: colors.text }}
        >
          <Picker.Item label={emptyLabel} value="" />
          {groups.map((g) => <Picker.Item key={g.chatId} label={g.title} value={g.chatId} />)}
          {known ? null : <Picker.Item label={`Chat ${value}`} value={value} />}
          <Picker.Item label="Enter a chat ID…" value={OTHER} />
        </Picker>
      </View>
      {typing ? (
        <TextInput
          accessibilityLabel={`${label}: chat ID`} style={styles.input} value={value} onChangeText={onChange}
          placeholder="-1001234567890 or @channel" placeholderTextColor={colors.quiet} autoCapitalize="none" autoCorrect={false}
        />
      ) : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    field: { gap: 6 },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
    pickerWrap: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.bg, overflow: 'hidden' },
  });
}
