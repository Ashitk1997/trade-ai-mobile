import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { shortAccountId } from '@/lib/account-id';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import {
  mergePositionRows,
  patchPositionProfit,
  removePositionRow,
  replacePositionRowsForAccount,
  upsertPositionRow,
  positionAccountConnected,
} from '@/lib/positions-merge';
import { POSITIONS_WS_STALE_MS } from '@/lib/positions-poll';
import { apiFetch } from '@/lib/api';
import { connectPositionsRealtime, type PositionsRealtimeConnection } from '@/lib/positions-realtime';
import { tickKey, useLiveTicks, type TickTarget } from '@/hooks/use-live-ticks';
import { extrapolateMt5FloatingProfit, isPlausibleLiveMarkForPosition } from '@/lib/position-profit-estimate';
import { parsePositionProfitPayload } from '@/lib/positions-profit-payload';

export type OpenPositionRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  /** Account status from the snapshot. Missing on live-monitor rows (those accounts are connected). */
  connectionStatus?: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  stopLoss?: number;
  takeProfit?: number;
  profit?: number;
  currentPrice?: number;
  priceSource?: 'stream' | 'poll';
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

export function useOpenPositions(
  token: string | null,
  poll: boolean,
  _pollMs?: number,
  _warmTickTargets: TickTarget[] = [],
  scopeAccountId?: string,
) {
  const [positions, setPositions] = useState<OpenPositionRow[]>([]);
  const [summary, setSummary] = useState<OpenPositionsResponse['summary'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [wsTickLive, setWsTickLive] = useState(false);
  const [movedKeys, setMovedKeys] = useState<Set<string>>(new Set());
  const brokerRowsRef = useRef<OpenPositionRow[]>([]);
  const missingProfitSyncRef = useRef<Set<string>>(new Set());
  const [positionsWsLive, setPositionsWsLive] = useState(false);
  const lastWsActivityRef = useRef(0);
  const realtimeRef = useRef<PositionsRealtimeConnection | undefined>(undefined);

  const tickTargets = useMemo(
    // No tick stream for a disconnected account: the API refuses it and the app would retry forever.
    () => positions.filter(positionAccountConnected).map((row) => ({ accountId: row.accountId, symbol: row.symbol })),
    [positions],
  );
  const liveTicks = useLiveTicks(token && poll ? token : null, tickTargets);

  const displayPositions = useMemo(() => {
    return positions.map((row) => {
      const priceCurrentHint = row.currentPrice;
      const tick = liveTicks[tickKey(row.accountId, row.symbol)];
      if (!tick) return row;
      const liveMark = row.side === 'BUY' ? tick.bid : tick.ask;
      if (
        !isPlausibleLiveMarkForPosition(
          { priceOpen: row.priceOpen, priceCurrent: priceCurrentHint, stopLoss: row.stopLoss, takeProfit: row.takeProfit },
          liveMark,
        )
      ) {
        return row;
      }
      const liveProfit = extrapolateMt5FloatingProfit(
        { priceOpen: row.priceOpen, profit: row.profit, priceCurrent: row.currentPrice },
        liveMark,
      );
      return {
        ...row,
        currentPrice: liveMark,
        priceSource: 'stream' as const,
        ...(liveProfit !== undefined ? { profit: liveProfit } : {}),
      };
    });
  }, [positions, liveTicks]);

  const tickLive = wsTickLive || Object.values(liveTicks).length > 0;

  const applyLoadedRows = useCallback(
    (
      next: OpenPositionRow[],
      dataSummary: OpenPositionsResponse['summary'] | null,
      hydrateForAccountId?: string | null,
    ) => {
      let merged = next;
      const scope = hydrateForAccountId?.trim() || null;
      if (scope && !scopeAccountId) {
        const withoutAccount = brokerRowsRef.current.filter((row) => row.accountId !== scope);
        merged = mergePositionRows(withoutAccount, next);
      }

      const moved = new Set<string>();
      const prevMap = new Map(brokerRowsRef.current.map((r) => [rowKey(r), r]));
      for (const row of merged) {
        const key = rowKey(row);
        const old = prevMap.get(key);
        if (old && (old.profit ?? 0) !== (row.profit ?? 0)) moved.add(key);
      }
      if (moved.size > 0) {
        setMovedKeys(moved);
        setTimeout(() => setMovedKeys(new Set()), 1800);
      }
      const withBrokerPrice = merged.map((row) => {
        const pc = row.currentPrice ?? (row as OpenPositionRow & { priceCurrent?: number }).priceCurrent;
        if (pc !== undefined && Number.isFinite(pc) && pc > 0 && row.currentPrice === undefined) {
          return { ...row, currentPrice: pc, priceSource: 'stream' as const };
        }
        return row;
      });
      brokerRowsRef.current = withBrokerPrice;
      setPositions(withBrokerPrice);
      const floatSum = withBrokerPrice.reduce((sum, row) => sum + (row.profit ?? 0), 0);
      setSummary(
        dataSummary ?? {
          totalPositions: withBrokerPrice.length,
          totalFloatingProfit: floatSum,
        },
      );
      setUpdatedAt(new Date());
    },
    [scopeAccountId],
  );

  const loadRestSnapshot = useCallback(async () => {
    if (!token) return;
    try {
      const path = scopeAccountId
        ? `/positions/snapshot?accountId=${encodeURIComponent(scopeAccountId)}`
        : '/positions/snapshot';
      const payload = await apiFetch<OpenPositionsResponse>(path, { token, skipLoader: true });
      applyLoadedRows(payload.positions ?? [], payload.summary ?? null, scopeAccountId ?? null);
    } catch {
      /* WS remains primary */
    }
  }, [token, scopeAccountId, applyLoadedRows]);

  useEffect(() => {
    if (!token || !poll) {
      setPositions([]);
      setSummary(null);
      return;
    }
    setLoading(true);
    setError('');
    let closed = false;
    const conn = connectPositionsRealtime(token, {
      onActivity: () => {
        lastWsActivityRef.current = Date.now();
        setWsTickLive(true);
      },
      onConnectionChange: (connected) => {
        setPositionsWsLive(connected);
        if (!connected) setWsTickLive(false);
      },
      onHydrate: (payload) => {
        const hydrateForAccountId =
          payload.accountId != null && String(payload.accountId).trim() !== ''
            ? String(payload.accountId)
            : null;
        applyLoadedRows(
          (payload.positions ?? []) as OpenPositionRow[],
          (payload.summary as OpenPositionsResponse['summary']) ?? null,
          hydrateForAccountId,
        );
        setLoading(false);
        setRefreshing(false);
        setError('');
      },
      onError: (payload) => {
        setError(typeof payload.message === 'string' ? payload.message : 'Position stream error.');
        setLoading(false);
        setRefreshing(false);
      },
      onPositionsSnapshot: (payload) => {
        if (!Array.isArray(payload.positions)) return;
        const aid = payload.accountId != null ? String(payload.accountId).trim() : '';
        const merged = aid
          ? replacePositionRowsForAccount(brokerRowsRef.current, aid, payload.positions)
          : mergePositionRows([], payload.positions);
        applyLoadedRows(merged, null);
      },
      onPositionOpened: (payload) => {
        applyLoadedRows(upsertPositionRow(brokerRowsRef.current, payload), null);
      },
      onPositionUpdated: (payload) => {
        applyLoadedRows(upsertPositionRow(brokerRowsRef.current, payload), null);
      },
      onPositionClosed: (payload) => {
        const aid = String(payload.accountId ?? '');
        const ticket = Number(payload.ticket ?? 0);
        if (!aid || !ticket) return;
        applyLoadedRows(removePositionRow(brokerRowsRef.current, aid, ticket), null);
      },
      onPendingUpdated: () => {
        /* Snapshots follow MRPC → API WebSocket. */
      },
      onPositionsSync: () => {
        lastWsActivityRef.current = Date.now();
        setWsTickLive(true);
      },
      onPositionProfit: (payload) => {
        const record = payload as Record<string, unknown>;
        const aid = String(record.accountId ?? '');
        const ticket = Number(record.ticket ?? 0);
        const profit = parsePositionProfitPayload(record);
        const priceCurrent =
          record.priceCurrent !== undefined && record.priceCurrent !== null
            ? Number(record.priceCurrent)
            : Number.NaN;
        if (!aid || !ticket) return;
        const hasProfit = profit !== undefined;
        const hasPrice = Number.isFinite(priceCurrent) && priceCurrent > 0;
        if (!hasProfit && !hasPrice) return;
        if (!brokerRowsRef.current.some((row) => row.accountId === aid && row.ticket === ticket)) {
          const missKey = `${aid}:${ticket}`;
          if (!missingProfitSyncRef.current.has(missKey)) {
            missingProfitSyncRef.current.add(missKey);
            realtimeRef.current?.requestSync(aid);
            setTimeout(() => missingProfitSyncRef.current.delete(missKey), 8_000);
          }
        }
        applyLoadedRows(
          patchPositionProfit(brokerRowsRef.current, aid, ticket, {
            ...(hasProfit ? { profit } : {}),
            ...(hasPrice ? { currentPrice: priceCurrent } : {}),
          }),
          null,
        );
      },
    });
    realtimeRef.current = conn;
    lastWsActivityRef.current = Date.now();
    if (scopeAccountId) {
      conn.requestSync(scopeAccountId);
      conn.requestHydrate(scopeAccountId);
    } else {
      conn.requestSync();
      conn.requestHydrate();
    }
    void loadRestSnapshot();

    const healthTimer = setInterval(() => {
      const socketOk = realtimeRef.current?.socket.connected === true;
      const fresh = lastWsActivityRef.current > 0 && Date.now() - lastWsActivityRef.current < POSITIONS_WS_STALE_MS;
      setWsTickLive(fresh && socketOk);
    }, 1_000);

    return () => {
      closed = true;
      conn.close();
      clearInterval(healthTimer);
      realtimeRef.current = undefined;
    };
  }, [token, poll, scopeAccountId, applyLoadedRows, loadRestSnapshot]);

  return {
    positions: displayPositions,
    summary,
    loading,
    refreshing,
    error,
    movedKeys,
    tickLive,
    updatedAt,
    positionsWsLive,
    usingRestFallback: false,
    reload: (background = false) => {
      if (!background) setRefreshing(true);
      const conn = realtimeRef.current;
      if (scopeAccountId) {
        conn?.requestSync(scopeAccountId);
        conn?.requestHydrate(scopeAccountId);
      } else {
        conn?.requestSync();
        conn?.requestHydrate();
        void loadRestSnapshot();
      }
      setTimeout(() => setRefreshing(false), 2_000);
    },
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
                  {!positionAccountConnected(row) ? (
                    <Text style={styles.offlineLine}>Disconnected · last known prices</Text>
                  ) : null}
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
              {row.currentPrice !== undefined ? (
                <Text style={[styles.detail, row.priceSource === 'stream' && styles.livePrice]}>
                  {row.priceSource === 'stream' ? 'MetaRPC' : 'Sync'} {formatPrice(row.currentPrice)}
                </Text>
              ) : null}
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
  offlineLine: { color: theme.danger, fontSize: 10, fontWeight: '700', marginBottom: 2 },
  idLine: { color: theme.quiet, fontSize: 9, marginBottom: 4, opacity: 0.92 },
  sym: { color: theme.text, fontSize: 13, fontWeight: '600' },
  buy: { color: theme.mint },
  sell: { color: theme.red },
  detail: { color: theme.muted, fontSize: 11, marginTop: 2 },
  livePrice: { color: theme.mint },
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