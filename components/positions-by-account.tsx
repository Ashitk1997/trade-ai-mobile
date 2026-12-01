import { StyleSheet, Text, View } from 'react-native';

import type { ModifyOrderRow } from '@/components/ModifyOrderModal';
import { OpenPositionRow, PositionsList } from '@/components/open-positions';
import { PendingOrdersList } from '@/components/pending-orders-list';
import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

export type AccountBucket = {
  accountId: string;
  label: string;
  openCount: number;
  pendingCount: number;
  float: number;
  openRows: OpenPositionRow[];
  pendingRows: ModifyOrderRow[];
};

export function PositionsByAccount({
  buckets,
  closingTicket,
  deletingPendingTicket,
  busyAccountId,
  onModifyOpen,
  onModifyPending,
  onDeletePending,
  onCloseOpen,
  onCloseAllOpen,
  onPartialClose,
  onDeleteAllPending,
  onSetSl,
}: {
  buckets: AccountBucket[];
  closingTicket: number | null;
  deletingPendingTicket?: number | null;
  busyAccountId?: string | null;
  onModifyOpen: (row: OpenPositionRow) => void;
  onModifyPending: (row: ModifyOrderRow) => void;
  onDeletePending: (row: ModifyOrderRow) => void;
  onCloseOpen: (row: OpenPositionRow) => void;
  onCloseAllOpen: (bucket: AccountBucket) => void;
  onPartialClose: (bucket: AccountBucket, percent: number) => void;
  onDeleteAllPending: (bucket: AccountBucket) => void;
  onSetSl: (bucket: AccountBucket) => void;
}) {
  const styles = useThemedStyles(createStyles);

  if (buckets.length === 0) {
    return <Text style={styles.empty}>No connected accounts.</Text>;
  }

  return (
    <View style={styles.wrap}>
      {buckets.map((bucket) => {
        const busy = busyAccountId === bucket.accountId;
        return (
          <View key={bucket.accountId} style={styles.block}>
            <Text style={styles.title}>{bucket.label}</Text>
            <Text style={styles.meta}>
              {bucket.openCount} open · {bucket.pendingCount} pending · float{' '}
              <Text style={bucket.float >= 0 ? styles.pos : styles.neg}>
                {bucket.float >= 0 ? '+' : ''}
                {bucket.float.toFixed(2)}
              </Text>
            </Text>
            {bucket.openCount > 0 ? (
              <View style={styles.btnRow}>
                <PrimaryButton
                  label={busy ? 'Working…' : 'Close all open'}
                  variant="danger"
                  disabled={busy || closingTicket !== null}
                  onPress={() => onCloseAllOpen(bucket)}
                />
                <PrimaryButton
                  label="25% out"
                  variant="ghost"
                  disabled={busy || closingTicket !== null}
                  onPress={() => onPartialClose(bucket, 0.25)}
                />
                <PrimaryButton
                  label="50% out"
                  variant="ghost"
                  disabled={busy || closingTicket !== null}
                  onPress={() => onPartialClose(bucket, 0.5)}
                />
                <PrimaryButton
                  label="Set SL"
                  variant="mint"
                  disabled={busy || closingTicket !== null}
                  onPress={() => onSetSl(bucket)}
                />
              </View>
            ) : null}
            {bucket.pendingCount > 0 ? (
              <PrimaryButton
                label={busy ? 'Canceling…' : `Delete all pending (${bucket.pendingCount})`}
                variant="danger"
                disabled={busy || deletingPendingTicket !== null}
                onPress={() => onDeleteAllPending(bucket)}
              />
            ) : null}
            {bucket.openCount > 0 ? (
              <PositionsList
                rows={bucket.openRows}
                compact
                onManualClose={onCloseOpen}
                onModify={onModifyOpen}
                closingTicket={closingTicket}
              />
            ) : bucket.openCount === 0 && bucket.pendingCount === 0 ? (
              <Text style={styles.empty}>No open trades or pending orders.</Text>
            ) : null}
            {bucket.pendingCount > 0 ? (
              <PendingOrdersList
                rows={bucket.pendingRows}
                showAccount={false}
                deletingTicket={deletingPendingTicket}
                onModify={onModifyPending}
                onDelete={onDeletePending}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 12 },
    block: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 10,
      padding: 12,
      backgroundColor: '#111614',
      gap: 8,
    },
    title: { color: theme.text, fontSize: 14, fontWeight: '700' },
    meta: { color: theme.muted, fontSize: 12 },
    btnRow: { gap: 6 },
    pos: { color: theme.mint, fontWeight: '700' },
    neg: { color: theme.red, fontWeight: '700' },
    empty: { color: theme.quiet, fontSize: 11 },
  });
}