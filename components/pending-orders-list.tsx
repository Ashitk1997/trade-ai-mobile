import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ModifyOrderRow } from '@/components/ModifyOrderModal';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

export function PendingOrdersList({
  rows,
  emptyLabel = 'No limit or stop orders.',
  showAccount = true,
  onModify,
  onDelete,
  deletingTicket,
}: {
  rows: ModifyOrderRow[];
  emptyLabel?: string;
  showAccount?: boolean;
  onModify: (row: ModifyOrderRow) => void;
  onDelete: (row: ModifyOrderRow) => void;
  deletingTicket?: number | null;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  if (rows.length === 0) {
    return <Text style={styles.empty}>{emptyLabel}</Text>;
  }

  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const busy = deletingTicket === row.ticket;
        return (
          <View key={`${row.accountId}-${row.ticket}`} style={styles.row}>
            <View style={styles.main}>
              {showAccount ? (
                <Text style={styles.accLine}>{brokerAccountTitle(row)} · login {row.accountLogin}</Text>
              ) : null}
              <Text style={styles.title}>
                {row.symbol}{' '}
                <Text style={row.side === 'BUY' ? styles.buy : styles.sell}>{row.side}</Text>
              </Text>
              <Text style={styles.detail}>
                #{row.ticket} · {row.volume} lots @ {formatPrice(row.priceOpen)}
                {row.orderType ? ` · ${row.orderType}` : ''}
              </Text>
              <Text style={styles.slTp}>
                SL {row.stopLoss ? formatPrice(row.stopLoss) : '—'} · TP {row.takeProfit ? formatPrice(row.takeProfit) : '—'}
              </Text>
            </View>
            <View style={styles.actions}>
              <Pressable
                onPress={() => onModify({ ...row, pending: true })}
                disabled={busy || deletingTicket !== null}
                style={({ pressed }) => [styles.modifyBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.modifyBtnText}>Modify</Text>
              </Pressable>
              <Pressable
                onPress={() => onDelete(row)}
                disabled={busy || (deletingTicket !== null && !busy)}
                style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.85 }]}
              >
                {busy ? (
                  <ActivityIndicator color={colors.red} size="small" />
                ) : (
                  <Text style={styles.deleteBtnText}>Delete</Text>
                )}
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    list: { gap: 4, marginTop: 4 },
    empty: { color: theme.quiet, fontSize: 12, lineHeight: 18 },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      paddingVertical: 10,
      borderTopWidth: 1,
      borderTopColor: theme.line,
    },
    main: { flex: 1, paddingRight: 4 },
    accLine: { color: theme.quiet, fontSize: 10, fontWeight: '600', marginBottom: 2, textTransform: 'uppercase' },
    title: { color: theme.text, fontSize: 13, fontWeight: '700' },
    buy: { color: theme.mint },
    sell: { color: theme.red },
    detail: { color: theme.muted, fontSize: 11, marginTop: 3 },
    slTp: { color: theme.quiet, fontSize: 10, marginTop: 2 },
    actions: { alignItems: 'flex-end', gap: 6 },
    modifyBtn: {
      ...buttonLayout.small,
      borderWidth: 1,
      borderColor: '#2f4a3d',
      backgroundColor: '#1a2420',
      minWidth: 62,
    },
    modifyBtnText: buttonLabelText('small', theme.mint),
    deleteBtn: {
      ...buttonLayout.small,
      borderWidth: 1,
      borderColor: '#5a3530',
      backgroundColor: '#2a211e',
      minWidth: 62,
    },
    deleteBtnText: buttonLabelText('small', theme.red),
  });
}