import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppLanguage } from '@/context/AppLanguageContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { INFO_TIP_LABEL, fieldHelp, type FieldHelpKey } from '@/lib/field-help';

/** Small "i" button: a tap shows what the field does, in the app language. Tap anywhere to close. */
export function InfoTip({ k }: { k: FieldHelpKey }) {
  const styles = useThemedStyles(createStyles);
  const { lang } = useAppLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={10}
        style={styles.icon}
        accessibilityRole="button"
        accessibilityLabel={INFO_TIP_LABEL[lang]}
      >
        <Text style={styles.iconText}>i</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityRole="button">
          <View style={styles.card}>
            <Text style={styles.body}>{fieldHelp(k, lang)}</Text>
            <Text style={styles.close}>{lang === 'mr' ? 'बंद करण्यासाठी tap करा' : lang === 'hi' ? 'बंद करने के लिए tap करें' : 'Tap to close'}</Text>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** A field label followed by its info tip, on one line. */
export function TipLabel({ k, style, children }: { k: FieldHelpKey; style?: StyleProp<TextStyle>; children: ReactNode }) {
  return (
    <View style={tipRow.row}>
      <Text style={[style, tipRow.text]}>{children}</Text>
      <InfoTip k={k} />
    </View>
  );
}

const tipRow = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: { flexShrink: 1 },
});

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    icon: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: theme.muted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconText: { color: theme.muted, fontSize: 11, fontWeight: '700', lineHeight: 13 },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
    card: { borderRadius: 12, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.panel, padding: 16, gap: 12 },
    body: { color: theme.text, fontSize: 14, lineHeight: 21 },
    close: { color: theme.quiet, fontSize: 11, textAlign: 'right' },
  });
}
