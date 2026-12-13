import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from 'react-native';

import { useAppTheme } from '@/context/AppThemeContext';
import { symbolDisabledNote, symbolKey, useSymbolAccess } from '@/lib/symbols';

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Style of the text field (keep the screen's own input look). */
  inputStyle?: StyleProp<TextStyle>;
  placeholder?: string;
  maxLength?: number;
  editable?: boolean;
  /** Called when the text field loses focus (e.g. save on blur). */
  onBlur?: () => void;
  /** Called after a chip is tapped, with the picked symbol. */
  onPick?: (symbol: string) => void;
};

/**
 * Symbol field: type any broker symbol (e.g. XAUUSDm), or tap one of the symbols that are on for
 * you. Disabled symbols are not offered; typing one shows a note.
 */
export function SymbolPicker({ value, onChange, inputStyle, placeholder = 'XAUUSD', maxLength = 32, editable = true, onBlur, onPick }: Props) {
  const { colors } = useAppTheme();
  const access = useSymbolAccess();
  const note = symbolDisabledNote(value, access.symbols);
  const current = symbolKey(value);
  return (
    <View>
      <TextInput
        style={inputStyle}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.quiet}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={maxLength}
        editable={editable}
        onBlur={onBlur}
      />
      {access.enabled.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {access.enabled.map((symbol) => {
            const active = symbolKey(symbol) === current;
            return (
              <Pressable
                key={symbol}
                disabled={!editable}
                onPress={() => {
                  onChange(symbol);
                  onPick?.(symbol);
                }}
                style={[styles.chip, { borderColor: active ? colors.accent : colors.line, backgroundColor: active ? colors.accentDim : 'transparent' }]}
              >
                <Text style={[styles.chipText, { color: active ? colors.accent : colors.muted }]}>{symbol}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 6, paddingTop: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  note: { fontSize: 11, marginTop: 4, lineHeight: 15 },
});
