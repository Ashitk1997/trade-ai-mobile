import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import { partialPercentOf, parseCloseLotsInput } from '@/lib/close-volume';
import type { OpenPositionRow } from '@/components/open-positions';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';


export function ClosePositionModal({
  row,
  lots,
  busy,
  onChangeLots,
  onClose,
  onConfirm,
}: {
  row: OpenPositionRow | null;
  lots: string;
  busy: boolean;
  onChangeLots: (value: string) => void;
  onClose: () => void;
  onConfirm: (volume: number) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  if (!row) return null;

  const parsed = parseCloseLotsInput(lots, row.volume);
  const invalid = lots.trim() !== '' && parsed === null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Close position</Text>
          <Text style={styles.meta}>
            #{row.ticket} {row.symbol} {row.side} · open {row.volume} lots
          </Text>
          <Text style={styles.label}>
            Lots to close (max {row.volume}) · use 25/50% or type lots; empty/Full = close all
          </Text>
          <TextInput
            style={styles.input}
            value={lots}
            onChangeText={onChangeLots}
            keyboardType="decimal-pad"
            placeholder={String(row.volume)}
            placeholderTextColor={colors.quiet}
          />
          <View style={styles.chips}>
            {([
              ['25%', 0.25],
              ['50%', 0.5],
              ['100%', 1],
            ] as const).map(([label, pct]) => (
              <Pressable
                key={label}
                style={styles.chip}
                onPress={() => onChangeLots(partialPercentOf(row.volume, pct))}
              >
                <Text style={styles.chipText}>{label}</Text>
              </Pressable>
            ))}
            <Pressable style={styles.chip} onPress={() => onChangeLots(String(row.volume))}>
              <Text style={styles.chipText}>Full</Text>
            </Pressable>
          </View>
          {invalid ? <Text style={styles.error}>Enter 0.01 to {row.volume} lots, or Full.</Text> : null}
          <View style={styles.actions}>
            <PrimaryButton label="Cancel" variant="ghost" onPress={onClose} disabled={busy} fill />
            <PrimaryButton
              label={
                busy
                  ? 'Closing…'
                  : parsed === null
                    ? 'Close at market'
                    : parsed === 0
                      ? 'Close full'
                      : `Close ${parsed} lots`
              }
              variant="danger"
              onPress={() => {
                if (parsed === null) return;
                onConfirm(parsed);
              }}
              loading={busy}
              disabled={busy || parsed === null}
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
    gap: 8,
  },
  title: { color: theme.text, fontSize: 17, fontWeight: '700' },
  meta: { color: theme.muted, fontSize: 13, lineHeight: 18 },
  label: { color: theme.muted, fontSize: 12, marginTop: 6 },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: theme.bg,
  },
  chipText: { color: theme.text, fontSize: 12, fontWeight: '600' },
  error: { color: theme.red, fontSize: 11 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  });
}
