import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ModifyOrderRow } from '@/components/ModifyOrderModal';
import { OpenPositionRow, PositionsList } from '@/components/open-positions';
import { Card, PrimaryButton } from '@/components/ui';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { shortAccountId } from '@/lib/account-id';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';


type LedgerTab = 'open' | 'pending' | 'history';

type HistoryRow = {
  accountId: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  profit?: number;
  closedAt?: number;
};

type AccountPnl = {
  accountId: string;
  accountLogin: string;
  brokerName: string;
  tradeCount: number;
  realizedProfit: number;
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

export function ManualTradeLedger({
  openRows,
  pendingRows,
  historyRows,
  historyPnl,
  positionsLoading,
  ownerEmail,
  closeMsg,
  modifyMsg,
  onModifyOpen,
  onModifyPending,
  onClosePosition,
  onCloseAll,
  closeAllBusy,
  closingTicket,
}: {
  openRows: OpenPositionRow[];
  pendingRows: ModifyOrderRow[];
  historyRows: HistoryRow[];
  historyPnl: AccountPnl[];
  positionsLoading: boolean;
  ownerEmail?: string;
  closeMsg?: string;
  modifyMsg?: string;
  onModifyOpen: (row: OpenPositionRow) => void;
  onModifyPending: (row: ModifyOrderRow) => void;
  onClosePosition: (row: OpenPositionRow) => void;
  onCloseAll: () => void;
  closeAllBusy: boolean;
  closingTicket: number | null;
}) {
  const styles = useThemedStyles(createStyles);
  const [tab, setTab] = useState<LedgerTab>('open');

  const tabs: { id: LedgerTab; label: string; count: number }[] = [
    { id: 'open', label: 'Open', count: openRows.length },
    { id: 'pending', label: 'Pending', count: pendingRows.length },
    { id: 'history', label: 'History', count: historyRows.length },
  ];

  const statusLine = modifyMsg || closeMsg;

  return (
    <Card>
      <Text style={styles.ledgerTitle}>Live book</Text>
      <Text style={styles.ledgerHint}>Open · pending · broker history (selected accounts only).</Text>
      {ownerEmail ? <Text style={styles.meta}>Workspace · {ownerEmail}</Text> : null}
      {statusLine ? <Text style={styles.okLine}>{statusLine}</Text> : null}

      <View style={styles.tabRow}>
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <Pressable key={item.id} onPress={() => setTab(item.id)} style={[styles.tab, active && styles.tabActive]}>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {item.label}
                {item.count > 0 ? ` (${item.count})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'open' ? (
        <View style={styles.panel}>
          {positionsLoading && openRows.length === 0 ? (
            <Text style={styles.empty}>Syncing open positions…</Text>
          ) : openRows.length === 0 ? (
            <Text style={styles.empty}>No open positions on selected accounts.</Text>
          ) : (
            <>
              <PositionsList
                rows={openRows}
                showAccount
                onManualClose={onClosePosition}
                onModify={onModifyOpen}
                closingTicket={closingTicket}
              />
              <PrimaryButton
                label={closeAllBusy ? 'Closing all…' : `Close all (${openRows.length})`}
                variant="danger"
                onPress={onCloseAll}
                loading={closeAllBusy}
                disabled={closeAllBusy || closingTicket !== null}
              />
            </>
          )}
        </View>
      ) : null}

      {tab === 'pending' ? (
        <View style={styles.panel}>
          {pendingRows.length === 0 ? (
            <Text style={styles.empty}>No limit/stop orders on broker.</Text>
          ) : (
            pendingRows.map((row) => (
              <View key={`${row.accountId}-${row.ticket}`} style={styles.orderCard}>
                <View style={styles.orderMain}>
                  <Text style={styles.orderTitle}>
                    {row.symbol} <Text style={row.side === 'BUY' ? styles.buy : styles.sell}>{row.side}</Text>
                  </Text>
                  <Text style={styles.orderMeta}>{brokerAccountTitle(row)}</Text>
                  <Text style={styles.orderDetail}>
                    #{row.ticket} · {row.volume} lots @ {formatPrice(row.priceOpen)}
                  </Text>
                  <Text style={styles.orderSlTp}>
                    SL {row.stopLoss ? formatPrice(row.stopLoss) : '—'} · TP {row.takeProfit ? formatPrice(row.takeProfit) : '—'}
                    {row.orderType ? ` · ${row.orderType}` : ''}
                  </Text>
                </View>
                <Pressable style={styles.modifyBtn} onPress={() => onModifyPending({ ...row, pending: true })}>
                  <Text style={styles.modifyBtnText}>Modify</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      ) : null}

      {tab === 'history' ? (
        <View style={styles.panel}>
          {historyPnl.length > 0 ? (
            <View style={styles.pnlBlock}>
              <Text style={styles.pnlHeading}>Realized P&L by account</Text>
              {historyPnl.map((row) => (
                <View key={row.accountId} style={styles.pnlRow}>
                  <Text style={styles.pnlAccount}>
                    {row.brokerName} · login {row.accountLogin}
                  </Text>
                  <Text style={[styles.pnlValue, row.realizedProfit >= 0 ? styles.pos : styles.neg]}>
                    {row.tradeCount} trades · {row.realizedProfit >= 0 ? '+' : ''}
                    {row.realizedProfit.toFixed(2)}
                  </Text>
                  <Text style={styles.pnlId}>ID {shortAccountId(row.accountId)}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {historyRows.length === 0 ? (
            <Text style={styles.empty}>No recent closed trades.</Text>
          ) : (
            historyRows.slice(0, 25).map((row) => (
              <View key={`${row.accountId}-${row.ticket}-${row.closedAt ?? 0}`} style={styles.historyRow}>
                <Text style={styles.historySym}>
                  {row.symbol} <Text style={row.side === 'BUY' ? styles.buy : styles.sell}>{row.side}</Text>
                </Text>
                <Text style={[styles.historyPnl, (row.profit ?? 0) >= 0 ? styles.pos : styles.neg]}>
                  {(row.profit ?? 0) >= 0 ? '+' : ''}
                  {(row.profit ?? 0).toFixed(2)}
                </Text>
                <Text style={styles.historyMeta}>
                  #{row.ticket} · {row.volume} lots · entry {formatPrice(row.priceOpen)}
                </Text>
              </View>
            ))
          )}
        </View>
      ) : null}
    </Card>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  ledgerTitle: { color: theme.text, fontSize: 16, fontWeight: '700' },
  ledgerHint: { color: theme.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
  meta: { color: theme.quiet, fontSize: 11, marginTop: 6 },
  okLine: { color: theme.mint, fontSize: 12, fontWeight: '600', marginTop: 8 },
  tabRow: { flexDirection: 'row', gap: 6, marginTop: 14, marginBottom: 4 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: '#111614',
    alignItems: 'center',
  },
  tabActive: { borderColor: theme.mint, backgroundColor: theme.mintDim },
  tabLabel: { color: theme.muted, fontSize: 11, fontWeight: '700' },
  tabLabelActive: { color: theme.mint },
  panel: { marginTop: 10 },
  empty: { color: theme.quiet, fontSize: 12, lineHeight: 18, paddingVertical: 8 },
  orderCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: theme.line,
    paddingTop: 10,
    marginTop: 8,
  },
  orderMain: { flex: 1 },
  orderTitle: { color: theme.text, fontSize: 14, fontWeight: '700' },
  orderMeta: { color: theme.quiet, fontSize: 10, marginTop: 2, textTransform: 'uppercase', fontWeight: '600' },
  orderDetail: { color: theme.muted, fontSize: 11, marginTop: 4 },
  orderSlTp: { color: theme.quiet, fontSize: 10, marginTop: 2 },
  buy: { color: theme.mint },
  sell: { color: theme.red },
  modifyBtn: {
    ...buttonLayout.small,
    borderWidth: 1,
    borderColor: '#2f4a3d',
    backgroundColor: '#1a2420',
    marginTop: 2,
  },
  modifyBtnText: buttonLabelText('small', theme.mint),
  pnlBlock: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    backgroundColor: '#111614',
    gap: 8,
  },
  pnlHeading: { color: theme.text, fontSize: 12, fontWeight: '700', marginBottom: 2 },
  pnlRow: { gap: 2 },
  pnlAccount: { color: theme.text, fontSize: 13, fontWeight: '600' },
  pnlValue: { fontSize: 12, fontWeight: '700' },
  pnlId: { color: theme.quiet, fontSize: 10 },
  pos: { color: theme.mint },
  neg: { color: theme.red },
  historyRow: {
    borderTopWidth: 1,
    borderTopColor: theme.line,
    paddingTop: 8,
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  historySym: { color: theme.text, fontSize: 13, fontWeight: '600', flex: 1 },
  historyPnl: { fontSize: 13, fontWeight: '800' },
  historyMeta: { width: '100%', color: theme.quiet, fontSize: 10 },
  });
}
