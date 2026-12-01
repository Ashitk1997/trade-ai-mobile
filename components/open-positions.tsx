import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { shortAccountId } from '@/lib/account-id';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { apiFetch } from '@/lib/api';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import EventSource from 'react-native-sse';

import { getApiBaseUrl } from '@/lib/config';
import { estimatePositionProfit, type ProfitAnchor } from '@/lib/position-profit-estimate';
import {
  TICK_ESTIMATE_MAX_AGE_MS,
  TICK_STREAM_LIVE_MS,
  TICK_UI_THROTTLE_MS,
} from '@/lib/live-tick-timing';
import { MAX_TICK_STREAMS, POSITIONS_POLL_MS } from '@/lib/positions-poll';
import type { TickTarget } from '@/hooks/use-live-ticks';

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

function streamKey(accountId: string, symbol: string) {
  return `${accountId}::${symbol.trim()}`;
}

export function useOpenPositions(
  token: string | null,
  poll: boolean,
  pollMs = POSITIONS_POLL_MS,
  warmTickTargets: TickTarget[] = [],
) {
  const [positions, setPositions] = useState<OpenPositionRow[]>([]);
  const [summary, setSummary] = useState<OpenPositionsResponse['summary'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [tickLive, setTickLive] = useState(false);
  /** Tickets whose profit changed on the last successful sync. */
  const [movedKeys, setMovedKeys] = useState<Set<string>>(new Set());
  const hadRows = useRef(false);
  const anchorsRef = useRef<Map<string, ProfitAnchor>>(new Map());
  const lastTickRef = useRef<Map<string, { bid: number; ask: number; source: 'stream' | 'poll'; receivedAt: number }>>(new Map());
  const brokerRowsRef = useRef<OpenPositionRow[]>([]);
  const [tickRevision, setTickRevision] = useState(0);

  const streamTargets = useMemo(() => {
    const keys = new Map<string, TickTarget>();
    for (const row of positions) {
      const k = streamKey(row.accountId, row.symbol);
      if (!keys.has(k)) keys.set(k, { accountId: row.accountId, symbol: row.symbol.trim() });
    }
    if (keys.size === 0) {
      for (const target of warmTickTargets) {
        const k = streamKey(target.accountId, target.symbol);
        if (!keys.has(k)) keys.set(k, target);
      }
    }
    return [...keys.values()].slice(0, MAX_TICK_STREAMS);
  }, [positions, warmTickTargets]);

  const allTargetsFit = useMemo(() => {
    const unique = new Set(positions.map((row) => streamKey(row.accountId, row.symbol)));
    return unique.size <= MAX_TICK_STREAMS;
  }, [positions]);

  const applyTicksToRows = useCallback((base: OpenPositionRow[]): OpenPositionRow[] => {
    return base.map((row) => {
      const tick = lastTickRef.current.get(streamKey(row.accountId, row.symbol));
      if (!tick || Date.now() - tick.receivedAt >= TICK_ESTIMATE_MAX_AGE_MS) return row;
      const anchor = anchorsRef.current.get(rowKey(row));
      const currentPrice = row.side === 'BUY' ? tick.bid : tick.ask;
      if (!anchor) {
        return { ...row, currentPrice, priceSource: tick.source };
      }
      return {
        ...row,
        profit: estimatePositionProfit(row, anchor, tick),
        currentPrice,
        priceSource: tick.source,
      };
    });
  }, []);

  const pricedPositions = useMemo(
    () => applyTicksToRows(positions),
    [positions, tickRevision, applyTicksToRows],
  );

  useEffect(() => {
    if (!poll || !token || streamTargets.length === 0) {
      setTickLive(false);
      return;
    }

    setTickLive(false);
    const sources = new Map<string, EventSource>();
    const streamTicks = new Map<string, number>();
    let uiTimer: ReturnType<typeof setTimeout> | undefined;

    const updateStreamStatus = () => {
      setTickLive(
        allTargetsFit
        && streamTicks.size === streamTargets.length
        && [...streamTicks.values()].every((time) => Date.now() - time < TICK_STREAM_LIVE_MS),
      );
    };

    const scheduleFlush = () => {
      if (uiTimer) return;
      uiTimer = setTimeout(() => {
        uiTimer = undefined;
        setTickRevision((n) => n + 1);
        setUpdatedAt(new Date());
        const next = applyTicksToRows(brokerRowsRef.current);
        const floatSum = next.reduce((s, r) => s + (r.profit ?? 0), 0);
        setSummary((prev) => (prev
          ? { ...prev, totalFloatingProfit: floatSum, totalPositions: next.length }
          : prev));
      }, TICK_UI_THROTTLE_MS);
    };

    const statusTimer = setInterval(() => {
      let expired = false;
      for (const [key, tick] of lastTickRef.current) {
        if (Date.now() - tick.receivedAt >= TICK_ESTIMATE_MAX_AGE_MS) {
          lastTickRef.current.delete(key);
          expired = true;
        }
      }
      if (expired) scheduleFlush();
      updateStreamStatus();
    }, 1_000);

    for (const target of streamTargets) {
      const key = streamKey(target.accountId, target.symbol);
      const query = `accountId=${encodeURIComponent(target.accountId)}&symbol=${encodeURIComponent(target.symbol)}`;
      const source = new EventSource(`${getApiBaseUrl()}/strategies/tick-stream?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        pollingInterval: 0,
      });
      sources.set(key, source);

      source.addEventListener('message', (event) => {
        if (!event.data) return;
        try {
          const payload = JSON.parse(event.data) as {
            type?: string;
            bid?: number;
            ask?: number;
            source?: string;
            message?: string;
          };
          if (payload.type === 'ready') return;
          if (payload.type === 'error') {
            streamTicks.delete(key);
            lastTickRef.current.delete(key);
            scheduleFlush();
            updateStreamStatus();
            return;
          }
          if (typeof payload.bid === 'number' && typeof payload.ask === 'number') {
            const tickSource = payload.source === 'stream' || payload.source === 'poll'
              ? payload.source
              : 'poll';
            lastTickRef.current.set(key, {
              bid: payload.bid,
              ask: payload.ask,
              source: tickSource,
              receivedAt: Date.now(),
            });
            if (tickSource === 'stream') streamTicks.set(key, Date.now());
            else streamTicks.delete(key);
            updateStreamStatus();
            scheduleFlush();
          }
        } catch {
          /* ignore */
        }
      });

      source.addEventListener('error', () => {
        streamTicks.delete(key);
        lastTickRef.current.delete(key);
        scheduleFlush();
        updateStreamStatus();
      });
    }

    return () => {
      if (uiTimer) clearTimeout(uiTimer);
      clearInterval(statusTimer);
      for (const source of sources.values()) source.close();
    };
  }, [streamTargets, allTargetsFit, token, poll, applyTicksToRows]);

  const displaySummary = useMemo(() => {
    if (!summary) return null;
    const floatSum = pricedPositions.reduce((sum, row) => sum + (row.profit ?? 0), 0);
    return { ...summary, totalFloatingProfit: floatSum, totalPositions: pricedPositions.length };
  }, [summary, pricedPositions]);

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
        const moved = new Set<string>();
        const prevMap = new Map(brokerRowsRef.current.map((r) => [rowKey(r), r]));
        for (const row of next) {
          const key = rowKey(row);
          const old = prevMap.get(key);
          if (old && (old.profit ?? 0) !== (row.profit ?? 0)) moved.add(key);
        }
        if (moved.size > 0) {
          setMovedKeys(moved);
          setTimeout(() => setMovedKeys(new Set()), 1800);
        }
        for (const row of next) {
          const tick = lastTickRef.current.get(streamKey(row.accountId, row.symbol));
          const mark =
            tick && Date.now() - tick.receivedAt < TICK_ESTIMATE_MAX_AGE_MS
              ? row.side === 'BUY'
                ? tick.bid
                : tick.ask
              : row.priceOpen;
          anchorsRef.current.set(rowKey(row), { mark, profit: row.profit ?? 0 });
        }
        if (next.length > 0) hadRows.current = true;
        brokerRowsRef.current = next;
        setPositions(next);
        setSummary(data.summary ?? null);
        setUpdatedAt(new Date());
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
    positions: pricedPositions,
    summary: displaySummary,
    loading,
    refreshing,
    error,
    movedKeys,
    tickLive,
    updatedAt,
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
              {row.currentPrice !== undefined ? (
                <Text style={[styles.detail, row.priceSource === 'stream' && styles.livePrice]}>
                  {row.priceSource === 'stream' ? 'Live' : 'Fallback'} {formatPrice(row.currentPrice)}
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