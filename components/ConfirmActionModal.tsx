import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

export function ConfirmActionModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const styles = useThemedStyles(createStyles);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <PrimaryButton label={cancelLabel} variant="ghost" onPress={onClose} disabled={busy} fill />
            <PrimaryButton
              label={busy ? 'Working…' : confirmLabel}
              variant="danger"
              onPress={onConfirm}
              loading={busy}
              disabled={busy}
              fill
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'center',
      padding: 20,
    },
    sheet: {
      backgroundColor: theme.panel,
      borderColor: theme.line,
      borderWidth: 1,
      borderRadius: 12,
      padding: 16,
      gap: 10,
    },
    title: { color: theme.text, fontSize: 17, fontWeight: '700' },
    message: { color: theme.muted, fontSize: 13, lineHeight: 18 },
    actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  });
}