import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import type { OpenPositionRow } from '@/components/open-positions';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';


export type ModifyOrderRow = OpenPositionRow & {
  orderType?: string;
  pending?: boolean;
};

function parseOptional(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

export function ModifyOrderModal({
  row,
  busy,
  onClose,
  onConfirm,
}: {
  row: ModifyOrderRow | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (body: { ticket: number; price?: number; stopLoss?: number; takeProfit?: number }) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [price, setPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');

  useEffect(() => {
    if (!row) return;
    setPrice(String(row.priceOpen));
    setStopLoss(row.stopLoss ? String(row.stopLoss) : '');
    setTakeProfit(row.takeProfit ? String(row.takeProfit) : '');
  }, [row]);

  if (!row) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Modify #{row.ticket}</Text>
          <Text style={styles.meta}>
            {brokerAccountTitle(row)} · {row.symbol} {row.side}
            {row.orderType ? ` · ${row.orderType}` : ''}
          </Text>
          {row.pending ? (
            <>
              <Text style={styles.label}>Entry / trigger price</Text>
              <TextInput
                style={styles.input}
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
                placeholderTextColor={colors.quiet}
              />
            </>
          ) : null}
          <Text style={styles.label}>Stop loss</Text>
          <TextInput
            style={styles.input}
            value={stopLoss}
            onChangeText={setStopLoss}
            keyboardType="decimal-pad"
            placeholder="Optional"
            placeholderTextColor={colors.quiet}
          />
          <Text style={styles.label}>Take profit</Text>
          <TextInput
            style={styles.input}
            value={takeProfit}
            onChangeText={setTakeProfit}
            keyboardType="decimal-pad"
            placeholder="Optional"
            placeholderTextColor={colors.quiet}
          />
          <View style={styles.actions}>
            <PrimaryButton label="Cancel" variant="ghost" onPress={onClose} disabled={busy} fill />
            <PrimaryButton
              label={busy ? 'Saving…' : 'Save'}
              onPress={() => {
                const body: { ticket: number; price?: number; stopLoss?: number; takeProfit?: number } = {
                  ticket: row.ticket,
                };
                const p = parseOptional(price);
                const sl = parseOptional(stopLoss);
                const tp = parseOptional(takeProfit);
                if (row.pending && p !== undefined && p !== row.priceOpen) body.price = p;
                if (sl !== undefined) body.stopLoss = sl;
                if (tp !== undefined) body.takeProfit = tp;
                if (Object.keys(body).length === 1) return;
                onConfirm(body);
              }}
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
    backgroundColor: '#111614',
    fontSize: 14,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  });
}
