import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

function parseOptional(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

export function BulkModifySlModal({
  visible,
  positionCount,
  scopeLabel,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  positionCount: number;
  scopeLabel?: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (stopLoss?: number, takeProfit?: number) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [error, setError] = useState('');

  if (!visible) return null;

  function submit() {
    const sl = parseOptional(stopLoss);
    const tp = parseOptional(takeProfit);
    if (sl === undefined && tp === undefined) {
      setError('Enter SL and/or TP.');
      return;
    }
    setError('');
    onConfirm(sl, tp);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Set SL on all positions</Text>
          <Text style={styles.meta}>
            Same stop loss for {positionCount} open position{positionCount === 1 ? '' : 's'}
            {scopeLabel ? ` on ${scopeLabel}` : ''}.
          </Text>
          <Text style={styles.label}>Stop loss</Text>
          <TextInput
            style={styles.input}
            value={stopLoss}
            onChangeText={setStopLoss}
            keyboardType="decimal-pad"
            placeholder="e.g. 2605.50"
            placeholderTextColor={colors.quiet}
            editable={!busy}
          />
          <Text style={styles.label}>Take profit (optional)</Text>
          <TextInput
            style={styles.input}
            value={takeProfit}
            onChangeText={setTakeProfit}
            keyboardType="decimal-pad"
            placeholder="Keep existing if blank"
            placeholderTextColor={colors.quiet}
            editable={!busy}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <PrimaryButton label="Cancel" variant="ghost" onPress={onClose} disabled={busy} fill />
            <PrimaryButton label={busy ? 'Updating…' : 'Apply all'} variant="mint" onPress={submit} loading={busy} disabled={busy} fill />
          </View>
          {busy ? <ActivityIndicator color={colors.mint} style={{ marginTop: 8 }} /> : null}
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
      gap: 8,
    },
    title: { color: theme.text, fontSize: 17, fontWeight: '700' },
    meta: { color: theme.muted, fontSize: 13, lineHeight: 18 },
    label: { color: theme.muted, fontSize: 12, marginTop: 4 },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: theme.text,
      backgroundColor: theme.bg,
      fontSize: 14,
    },
    error: { color: theme.red, fontSize: 11 },
    actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  });
}