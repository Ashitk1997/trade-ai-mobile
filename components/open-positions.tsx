import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { shortAccountId } from '@/lib/account-id';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { apiFetch } from '@/lib/api';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import { POSITIONS_POLL_MS } from '@/lib/positions-poll';

export type OpenPositionRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  stopLoss?: number;
  takeProfit?: number;
  profit?: number;
};

type OpenPositionsResponse = {
  positions: OpenPositionRow[];
  summary: {
    totalPositions: number;
    totalFloatingProfit: number;
    totalBalance?: number;
    totalEquity?: number;
    currency?: string;
    ownerId?: string;
    ownerEmail?: string;
  };
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

function rowKey(row: OpenPositionRow) {
  return `${row.accountId}:${row.ticket}`;
}

export function useOpenPositions(token: string | null, poll: boolean, pollMs = POSITIONS_POLL_MS) {
  const [positions, setPositions] = useState<OpenPositionRow[]>([]);
  const [summary, setSummary] = useState<OpenPositionsResponse['summary'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  /** Tickets whose profit changed on the last successful sync. */
  const [movedKeys, setMovedKeys] = useState<Set<string>>(new Set());
  const hadRows = useRef(false);

  const load = useCallback(
    async (opts?: { background?: boolean; userPull?: boolean }) => {
      if (!token) return;
      const background = Boolean(opts?.background);
      const userPull = Boolean(opts?.userPull);
      if (!background) {
        if (!hadRows.current) setLoading(true);
        if (userPull) setRefreshing(true);
      }
      if (!background) setError('');
      try {
        const data = await apiFetch<OpenPositionsResponse>('/brokers/accounts/open-positions', {
          token,
          skipLoader: background,
        });
        const next = data.positions ?? [];
        setPositions((prev) => {
          const moved = new Set<string>();
          const prevMap = new Map(prev.map((r) => [rowKey(r), r]));
          for (const row of next) {
            const key = rowKey(row);
            const old = prevMap.get(key);
            if (old && (old.profit ?? 0) !== (row.profit ?? 0)) moved.add(key);
          }
          setMovedKeys(moved);
          if (moved.size > 0) {
            setTimeout(() => setMovedKeys(new Set()), 1800);
          }
          if (next.length > 0) hadRows.current = true;
          return next;
        });
        setSummary(data.summary ?? null);
      } catch (e) {
        if (!background) {
          setError(e instanceof Error ? e.message : 'Could not load positions');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (!token || !poll) {
      setPositions([]);
      setSummary(null);
      return;
    }
    void load({ background: false });
    const timer = setInterval(() => void load({ background: true }), pollMs);
    return () => clearInterval(timer);
  }, [token, poll, pollMs, load]);

  return {
    positions,
    summary,
    loading,
    refreshing,
    error,
    movedKeys,
    reload: (background = false) => load({ background, userPull: !background }),
  };
}

export function PositionsList({
  rows,
  compact,
  emptyLabel = 'No open positions',
  showAccount = false,
  showAccountId = false,
  ownerEmail,
  onManualClose,
  onModify,
  closingTicket,
  movedKeys,
}: {
  rows: OpenPositionRow[];
  compact?: boolean;
  emptyLabel?: string;
  /** Show broker · login on each row (combined all-accounts list). */
  showAccount?: boolean;
  showAccountId?: boolean;
  ownerEmail?: string;
  onManualClose?: (row: OpenPositionRow) => void;
  onModify?: (row: OpenPositionRow) => void;
  closingTicket?: number | null;
  movedKeys?: Set<string>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  if (rows.length === 0) {
    return <Text style={styles.empty}>{emptyLabel}</Text>;
  }
  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const pnl = row.profit ?? 0;
        const key = rowKey(row);
        const moved = movedKeys?.has(key);
        return (
          <View
            key={key}
            style={[styles.row, compact && styles.rowCompact, moved ? styles.rowMoved : undefined]}
          >
            <View style={styles.rowLeft}>
              {showAccount ? (
                <>
                  <Text style={styles.accLine}>
                    {brokerAccountTitle(row)} · login {row.accountLogin}
                  </Text>
                  {showAccountId ? (
                    <Text style={styles.idLine}>
                      ID {shortAccountId(row.accountId)}
                      {ownerEmail ? ` · ${ownerEmail}` : ''}
                    </Text>
                  ) : null}
                </>
              ) : null}
              <Text style={styles.sym}>
                {row.symbol}{' '}
                <Text style={row.side === 'BUY' ? styles.buy : styles.sell}>{row.side}</Text>
              </Text>
              <Text style={styles.detail}>
                #{row.ticket} · {row.volume} lots @ {formatPrice(row.priceOpen)}
              </Text>
              {(row.stopLoss !== undefined && row.stopLoss > 0) || (row.takeProfit !== undefined && row.takeProfit > 0) ? (
                <Text style={styles.slTp}>
                  SL {row.stopLoss ? formatPrice(row.stopLoss) : '—'} · TP {row.takeProfit ? formatPrice(row.takeProfit) : '—'}
                </Text>
              ) : null}
            </View>
            <View style={styles.rowRight}>
              <Text style={[styles.pnl, pnl >= 0 ? styles.pnlPos : styles.pnlNeg]}>
                {pnl >= 0 ? '+' : ''}
                {pnl.toFixed(2)}
              </Text>
              {onModify ? (
                <Pressable
                  onPress={() => onModify(row)}
                  disabled={closingTicket === row.ticket}
                  style={({ pressed }) => [styles.modifyBtn, pressed && { opacity: 0.8 }]}
                >
                  <Text style={styles.modifyBtnText}>Modify</Text>
                </Pressable>
              ) : null}
              {onManualClose ? (
                <Pressable
                  onPress={() => onManualClose(row)}
                  disabled={closingTicket === row.ticket}
                  style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.8 }]}
                  accessibilityLabel={`Close position ${row.ticket}`}
                >
                  {closingTicket === row.ticket ? (
                    <ActivityIndicator color={colors.red} size="small" />
                  ) : (
                    <Text style={styles.closeBtnText}>Exit</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function AccountPositionsBlock({
  accountId,
  rows,
  loading,
}: {
  accountId: string;
  rows: OpenPositionRow[];
  loading?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const mine = rows.filter((r) => r.accountId === accountId);
  if (loading && mine.length === 0) {
    return (
      <View style={styles.block}>
        <ActivityIndicator color={colors.mint} size="small" />
      </View>
    );
  }
  if (mine.length === 0) return null;
  const float = mine.reduce((s, r) => s + (r.profit ?? 0), 0);
  return (
    <View style={styles.block}>
      <Text style={styles.blockTitle}>
        Open positions ({mine.length}) · float {float >= 0 ? '+' : ''}
        {float.toFixed(2)}
      </Text>
      <PositionsList rows={mine} compact />
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  list: { gap: 6, marginTop: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: theme.line,
  },
  rowMoved: {
    backgroundColor: '#1a2520',
    borderTopColor: '#3d6b52',
  },
  rowCompact: { paddingVertical: 6 },
  rowLeft: { flex: 1, paddingRight: 8 },
  accLine: { color: theme.quiet, fontSize: 10, fontWeight: '600', marginBottom: 2, textTransform: 'uppercase' },
  idLine: { color: theme.quiet, fontSize: 9, marginBottom: 4, opacity: 0.92 },
  sym: { color: theme.text, fontSize: 13, fontWeight: '600' },
  buy: { color: theme.mint },
  sell: { color: theme.red },
  detail: { color: theme.muted, fontSize: 11, marginTop: 2 },
  slTp: { color: theme.quiet, fontSize: 10, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 6 },
  pnl: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  modifyBtn: {
    ...buttonLayout.small,
    borderWidth: 1,
    borderColor: '#2f4a3d',
    backgroundColor: '#1a2420',
    minWidth: 58,
  },
  modifyBtnText: buttonLabelText('small', theme.mint),
  closeBtn: {
    ...buttonLayout.small,
    borderWidth: 1,
    borderColor: '#5a3530',
    backgroundColor: '#2a211e',
    minWidth: 56,
  },
  closeBtnText: buttonLabelText('small', theme.red),
  pnlPos: { color: theme.mint },
  pnlNeg: { color: theme.red },
  empty: { color: theme.quiet, fontSize: 11, marginTop: 6 },
  block: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: theme.line },
  blockTitle: { color: theme.muted, fontSize: 11, fontWeight: '600', marginBottom: 4 },
  });
}