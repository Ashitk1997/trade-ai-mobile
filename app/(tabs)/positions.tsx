import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BulkModifySlModal } from '@/components/BulkModifySlModal';
import { ClosePositionModal } from '@/components/ClosePositionModal';
import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { ModifyOrderModal, type ModifyOrderRow } from '@/components/ModifyOrderModal';
import { PendingOrdersList } from '@/components/pending-orders-list';
import { ProfitProtectPicker } from '@/components/ProfitProtectPicker';
import { AccountBucket, PositionsByAccount } from '@/components/positions-by-account';
import type { ProfitProtectSettings } from '@/lib/profit-protect-types';
import { OpenPositionRow, PositionsList, useOpenPositions } from '@/components/open-positions';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { MarketSwitch } from '@/components/MarketSwitch';
import IndiaPositionsScreen from '@/app/(menu)/india-positions';
import { useMarket } from '@/lib/market-choice';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import { POSITIONS_FALLBACK_POLL_MS } from '@/lib/positions-poll';

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};

/** Forex or India positions, by the Forex | India switch. */
export default function PositionsTab() {
  const market = useMarket();
  return market === 'india' ? <IndiaPositionsScreen header={<MarketSwitch />} /> : <PositionsScreen />;
}

function PositionsScreen() {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [listError, setListError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [closingTicket, setClosingTicket] = useState<number | null>(null);
  const [closeDraft, setCloseDraft] = useState<OpenPositionRow | null>(null);
  const [closeLots, setCloseLots] = useState('');
  const [modifyDraft, setModifyDraft] = useState<ModifyOrderRow | null>(null);
  const [modifyBusy, setModifyBusy] = useState(false);
  const [bulkModifyOpen, setBulkModifyOpen] = useState(false);
  const [bulkModifyBusy, setBulkModifyBusy] = useState(false);
  const [pendingOrders, setPendingOrders] = useState<ModifyOrderRow[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [deletingPendingTicket, setDeletingPendingTicket] = useState<number | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [bulkModifyScope, setBulkModifyScope] = useState<{
    accountIds?: string[];
    label: string;
    count: number;
  } | null>(null);
  const [profitProtectBusy, setProfitProtectBusy] = useState(false);
  const [profitProtectMsg, setProfitProtectMsg] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'one'; row: ModifyOrderRow }
    | { kind: 'bulk'; accountIds?: string[]; count: number; title: string }
    | null
  >(null);

  const connected = useMemo(
    () => accounts.filter((a) => a.connectionStatus === 'CONNECTED'),
    [accounts],
  );

  const warmTickTargets = useMemo(
    () => connected.map((account) => ({ accountId: account.id, symbol: 'XAUUSD' })),
    [connected],
  );

  const {
    positions,
    summary,
    loading,
    refreshing,
    error,
    movedKeys,
    tickLive,
    reload,
    updatedAt,
    usingRestFallback,
  } = useOpenPositions(
    token,
    connected.length > 0,
    POSITIONS_FALLBACK_POLL_MS,
    warmTickTargets,
  );

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiFetch<BrokerAccount[]>('/brokers/accounts', { token });
      setAccounts(data);
      setListError('');
    } catch (e) {
      setListError(e instanceof Error ? e.message : 'Could not load accounts');
    }
  }, [token]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const loadPendingOrders = useCallback(async (brokerFallback = false) => {
    if (!token || connected.length === 0) {
      setPendingOrders([]);
      return;
    }
    setPendingLoading(true);
    try {
      const path = brokerFallback ? '/brokers/accounts/pending-orders' : '/positions/snapshot';
      const data = await apiFetch<{ orders?: ModifyOrderRow[]; pendingOrders?: ModifyOrderRow[] }>(path, {
        token,
        skipLoader: true,
      });
      const list = data.pendingOrders ?? data.orders;
      setPendingOrders(Array.isArray(list) ? list : []);
    } catch {
      if (!brokerFallback) {
        await loadPendingOrders(true);
      }
    } finally {
      setPendingLoading(false);
    }
  }, [token, connected.length]);

  useEffect(() => {
    void loadPendingOrders();
    if (!token || connected.length === 0 || !usingRestFallback) return;
    const timer = setInterval(() => void loadPendingOrders(true), POSITIONS_FALLBACK_POLL_MS);
    return () => clearInterval(timer);
  }, [token, connected.length, loadPendingOrders, usingRestFallback]);

  const sortedAll = useMemo(
    () => [...positions].sort((a, b) => a.ticket - b.ticket || a.accountId.localeCompare(b.accountId)),
    [positions],
  );

  const accountBuckets = useMemo((): AccountBucket[] => {
    const map = new Map<string, AccountBucket>();
    for (const a of connected) {
      map.set(a.id, {
        accountId: a.id,
        label: brokerAccountLabel(a),
        openCount: 0,
        pendingCount: 0,
        float: 0,
        openRows: [],
        pendingRows: [],
      });
    }
    for (const row of positions) {
      const bucket =
        map.get(row.accountId) ??
        ({
          accountId: row.accountId,
          label: brokerAccountLabel(row),
          openCount: 0,
          pendingCount: 0,
          float: 0,
          openRows: [],
          pendingRows: [],
        } satisfies AccountBucket);
      bucket.openCount += 1;
      bucket.float += row.profit ?? 0;
      bucket.openRows.push(row);
      map.set(row.accountId, bucket);
    }
    for (const row of pendingOrders) {
      const bucket =
        map.get(row.accountId) ??
        ({
          accountId: row.accountId,
          label: brokerAccountLabel(row),
          openCount: 0,
          pendingCount: 0,
          float: 0,
          openRows: [],
          pendingRows: [],
        } satisfies AccountBucket);
      bucket.pendingCount += 1;
      bucket.pendingRows.push(row);
      map.set(row.accountId, bucket);
    }
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [positions, pendingOrders, connected]);

  const perAccount = useMemo(
    () =>
      accountBuckets.map((b) => ({
        label: b.label,
        count: b.openCount,
        pending: b.pendingCount,
        float: b.float,
      })),
    [accountBuckets],
  );

  const totalFloat = summary?.totalFloatingProfit ?? positions.reduce((s, r) => s + (r.profit ?? 0), 0);

  async function runBulkClose(body: { accountIds?: string[]; volumePercent?: number }) {
    if (!token) return;
    if (body.accountIds?.length === 1) {
      setBusyAccountId(body.accountIds[0]);
    } else if (!body.accountIds) {
      if (body.volumePercent) setBusyAccountId('__all__');
      else setClosingTicket(-1);
    }
    setActionMsg('');
    try {
      const payload = await apiFetch<{ outcomes: { ok: boolean }[]; elapsedMs: number }>(
        '/brokers/accounts/close-positions/bulk',
        { method: 'POST', token, body: JSON.stringify(body) },
      );
      const ok = payload.outcomes.filter((o) => o.ok).length;
      const pct = body.volumePercent ? ` · ${Math.round(body.volumePercent * 100)}% partial` : '';
      setActionMsg(`Closed ${ok} position(s)${pct} in ${(payload.elapsedMs / 1000).toFixed(2)}s`);
      await reload(true);
    } catch (e) {
      setActionMsg(e instanceof ApiError ? e.message : 'Bulk close failed');
    } finally {
      setClosingTicket(null);
      setBusyAccountId(null);
    }
  }

  function confirmPartialCloseAll(percent: number) {
    if (positions.length === 0) return;
    const label = `${Math.round(percent * 100)}%`;
    Alert.alert(
      `Partial close all (${label})`,
      `Close ${label} of every open position on all connected accounts?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', style: 'destructive', onPress: () => void runBulkClose({ volumePercent: percent }) },
      ],
    );
  }

  function confirmCloseAccount(bucket: AccountBucket) {
    if (bucket.openCount === 0) return;
    Alert.alert(
      'Close account positions',
      `Close all ${bucket.openCount} open position(s) on ${bucket.label}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close all',
          style: 'destructive',
          onPress: () => void runBulkClose({ accountIds: [bucket.accountId] }),
        },
      ],
    );
  }

  function confirmPartialCloseAccount(bucket: AccountBucket, percent: number) {
    const label = `${Math.round(percent * 100)}%`;
    Alert.alert(
      `Partial close (${label})`,
      `Close ${label} of each open position on ${bucket.label}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: 'destructive',
          onPress: () => void runBulkClose({ accountIds: [bucket.accountId], volumePercent: percent }),
        },
      ],
    );
  }

  async function runCancelPendingBulk(accountIds?: string[]) {
    if (!token) return;
    const single = accountIds?.length === 1 ? accountIds[0] : null;
    setBusyAccountId(single ?? (accountIds ? null : '__pending_all__'));
    setActionMsg('');
    try {
      const payload = await apiFetch<{ canceled: number; requested: number; elapsedMs: number }>(
        '/brokers/accounts/cancel-pending/bulk',
        {
          method: 'POST',
          token,
          body: JSON.stringify(accountIds?.length ? { accountIds } : {}),
        },
      );
      setActionMsg(`Deleted ${payload.canceled}/${payload.requested} pending order(s).`);
      await loadPendingOrders();
    } catch (e) {
      setActionMsg(e instanceof ApiError ? e.message : 'Could not delete pending orders');
    } finally {
      setBusyAccountId(null);
    }
  }

  function confirmDeleteAllPending(accountIds?: string[]) {
    const rows = accountIds
      ? pendingOrders.filter((o) => accountIds.includes(o.accountId))
      : pendingOrders;
    if (rows.length === 0) return;
    const title = accountIds?.length === 1 ? brokerAccountLabel(rows[0]!) : 'All connected accounts';
    setPendingConfirm({
      kind: 'bulk',
      accountIds,
      count: rows.length,
      title,
    });
  }

  function confirmCloseAll() {
    if (positions.length === 0) return;
    Alert.alert(
      'Close all positions',
      `Close all ${positions.length} open position(s) across connected accounts?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close all',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (!token) return;
              setClosingTicket(-1);
              setActionMsg('');
              try {
                const payload = await apiFetch<{ outcomes: { ok: boolean }[]; elapsedMs: number }>(
                  '/brokers/accounts/close-positions/bulk',
                  { method: 'POST', token, body: JSON.stringify({}) },
                );
                const ok = payload.outcomes.filter((o) => o.ok).length;
                setActionMsg(`Closed ${ok} position(s) in ${(payload.elapsedMs / 1000).toFixed(2)}s`);
                await reload();
              } catch (e) {
                setActionMsg(e instanceof ApiError ? e.message : 'Bulk close failed');
              } finally {
                setClosingTicket(null);
              }
            })();
          },
        },
      ],
    );
  }

  function openClose(row: OpenPositionRow) {
    setCloseDraft(row);
    setCloseLots('');
  }

  async function applyProfitProtect(settings: ProfitProtectSettings) {
    if (!token || connected.length === 0) return;
    const accountIds = connected.map((a) => a.id);
    setProfitProtectBusy(true);
    setProfitProtectMsg('');
    setActionMsg('');
    try {
      const payload = await apiFetch<{ updated: number }>('/brokers/accounts/manual-profit-protect/bulk', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ accountIds, profitProtect: settings }),
      });
      const msg = `Saved on ${payload.updated ?? accountIds.length} account(s): profit protection ${settings.enabled ? 'on' : 'off'}, SL protection ${settings.lossGuard?.enabled ? 'on' : 'off'}.`;
      setProfitProtectMsg(msg);
      setActionMsg(msg);
    } catch (e) {
      const err = e instanceof ApiError ? e.message : 'Could not save profit protection';
      setProfitProtectMsg(err);
      setActionMsg(err);
    } finally {
      setProfitProtectBusy(false);
    }
  }

  async function runDeletePending(row: ModifyOrderRow) {
    if (!token) return;
    setDeletingPendingTicket(row.ticket);
    setActionMsg('');
    try {
      await apiFetch(`/brokers/accounts/${row.accountId}/close-position`, {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify({ ticket: row.ticket, volume: 0 }),
      });
      setActionMsg(`Deleted pending #${row.ticket} (${row.symbol}).`);
      await Promise.all([reload(true), loadPendingOrders()]);
    } catch (e) {
      setActionMsg(e instanceof ApiError ? e.message : 'Could not delete order');
    } finally {
      setDeletingPendingTicket(null);
    }
  }

  async function runModify(body: { ticket: number; price?: number; stopLoss?: number; takeProfit?: number }) {
    if (!token || !modifyDraft) return;
    setModifyBusy(true);
    setActionMsg('');
    try {
      await apiFetch(`/brokers/accounts/${modifyDraft.accountId}/modify-order`, {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify(body),
      });
      setActionMsg(`Modified #${modifyDraft.ticket}.`);
      setModifyDraft(null);
      await Promise.all([reload(true), loadPendingOrders()]);
    } catch (e) {
      setActionMsg(e instanceof ApiError ? e.message : 'Modify failed');
    } finally {
      setModifyBusy(false);
    }
  }

  async function runBulkModify(stopLoss?: number, takeProfit?: number) {
    if (!token) return;
    setBulkModifyBusy(true);
    setActionMsg('');
    try {
      const scope = bulkModifyScope;
      const payload = await apiFetch<{ outcomes: { ok: boolean }[]; requested: number; elapsedMs: number }>(
        '/brokers/accounts/modify-positions/bulk',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            ...(scope?.accountIds?.length ? { accountIds: scope.accountIds } : {}),
            ...(stopLoss !== undefined ? { stopLoss } : {}),
            ...(takeProfit !== undefined ? { takeProfit } : {}),
          }),
        },
      );
      const ok = payload.outcomes.filter((o) => o.ok).length;
      setActionMsg(
        `Updated ${ok}/${payload.requested} on ${scope?.label ?? 'all accounts'} in ${(payload.elapsedMs / 1000).toFixed(2)}s`,
      );
      setBulkModifyOpen(false);
      setBulkModifyScope(null);
      await reload(true);
    } catch (e) {
      setActionMsg(e instanceof ApiError ? e.message : 'Bulk modify failed');
    } finally {
      setBulkModifyBusy(false);
    }
  }

  async function runClose(volume: number) {
    if (!token || !closeDraft) return;
    const row = closeDraft;
    setClosingTicket(row.ticket);
    setActionMsg('');
    try {
      await apiFetch(`/brokers/accounts/${row.accountId}/close-position`, {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify({ ticket: row.ticket, volume }),
      });
      setActionMsg(volume === 0 ? `Position #${row.ticket} fully closed.` : `Closed ${volume} lots on #${row.ticket}.`);
      setCloseDraft(null);
      await reload(true);
    } catch (e) {
      setActionMsg(e instanceof ApiError ? e.message : 'Close failed');
    } finally {
      setClosingTicket(null);
    }
  }

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={() => {
        void loadAccounts();
        void reload(false);
        void loadPendingOrders();
      }}
    >
      <MarketSwitch />
      <View>
        <Eyebrow>LIVE FROM MT5</Eyebrow>
        <Title>All positions</Title>
        <Hint>
          {tickLive
            ? 'Live · hybrid P/L: broker sync every 5s + tick stream between syncs (web parity).'
            : positions.length > 0
              ? 'Fallback · price/P/L updates ~every 3s from API poll until MetaRPC stream is live. Pull to refresh if stuck.'
              : 'Connect MT5 and open positions — ticks fill price/P/L between 5s broker syncs.'}
        </Hint>
        {positions.length > 0 && updatedAt ? (
          <Text style={styles.tickStatus}>
            {tickLive ? '● Stream live' : '○ Poll mode'} · broker sync {updatedAt.toLocaleTimeString()}
          </Text>
        ) : null}
      </View>

      <PlanUsageBanner />

      {(error || listError) ? <Text style={styles.error}>{error || listError}</Text> : null}
      {actionMsg ? <Text style={styles.actionMsg}>{actionMsg}</Text> : null}

      {connected.length === 0 ? (
        <Card>
          <Hint>Connect brokers in Accounts tab.</Hint>
        </Card>
      ) : (
        <>
          <Card>
            <ProfitProtectPicker
              accountIds={connected.map((a) => a.id)}
              busy={profitProtectBusy}
              statusMessage={profitProtectMsg}
              onApply={applyProfitProtect}
            />
          </Card>

          <Card>
            <Text style={styles.stats}>
              {summary?.totalPositions ?? positions.length} open across {connected.length} account
              {connected.length !== 1 ? 's' : ''}
            </Text>
            <Text style={styles.stats}>
              Total float{' '}
              <Text style={totalFloat >= 0 ? styles.pos : styles.neg}>
                {totalFloat >= 0 ? '+' : ''}
                {totalFloat.toFixed(2)}
                {summary?.currency ? ` ${summary.currency}` : ''}
              </Text>
            </Text>
            {summary?.totalEquity !== undefined ? (
              <Text style={styles.statsSub}>
                Equity {summary.totalEquity.toFixed(2)} · Balance {summary.totalBalance?.toFixed(2) ?? '—'}
              </Text>
            ) : null}
            <PrimaryButton
              label={refreshing ? 'Syncing…' : 'Refresh P/L'}
              variant="ghost"
              loading={refreshing && !loading}
              disabled={refreshing}
              onPress={() => void reload(false)}
            />
            {positions.length > 0 ? (
              <>
                <PrimaryButton
                  label={bulkModifyBusy ? 'Updating SL…' : `Set all SL (${positions.length})`}
                  variant="mint"
                  loading={bulkModifyBusy}
                  disabled={bulkModifyBusy || closingTicket !== null || refreshing}
                  onPress={() => {
                    setBulkModifyScope({ label: 'all accounts', count: positions.length });
                    setBulkModifyOpen(true);
                  }}
                />
                <PrimaryButton
                  label={busyAccountId === '__all__' ? 'Partial 25%…' : 'All accounts · 25% out'}
                  variant="ghost"
                  disabled={closingTicket !== null || refreshing || busyAccountId !== null}
                  onPress={() => confirmPartialCloseAll(0.25)}
                />
                <PrimaryButton
                  label={busyAccountId === '__all__' ? 'Partial 50%…' : 'All accounts · 50% out'}
                  variant="ghost"
                  disabled={closingTicket !== null || refreshing || busyAccountId !== null}
                  onPress={() => confirmPartialCloseAll(0.5)}
                />
                <PrimaryButton
                  label={closingTicket === -1 ? 'Closing all…' : `Close all open (${positions.length})`}
                  variant="danger"
                  loading={closingTicket === -1}
                  disabled={closingTicket !== null || refreshing}
                  onPress={confirmCloseAll}
                />
              </>
            ) : null}
            {pendingOrders.length > 0 ? (
              <PrimaryButton
                label={
                  busyAccountId === '__pending_all__'
                    ? 'Deleting pending…'
                    : `Delete all pending (${pendingOrders.length})`
                }
                variant="danger"
                disabled={busyAccountId !== null || deletingPendingTicket !== null}
                onPress={() => confirmDeleteAllPending()}
              />
            ) : null}
          </Card>

          {perAccount.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
              <View style={styles.chipsRow}>
                {perAccount.map((row) => (
                  <View key={row.label} style={styles.chip}>
                    <Text style={styles.chipLabel} numberOfLines={1}>
                      {row.label}
                    </Text>
                    <Text style={styles.chipMeta}>
                      {row.count} open · {row.pending} pending ·{' '}
                      <Text style={row.float >= 0 ? styles.pos : styles.neg}>
                        {row.float >= 0 ? '+' : ''}
                        {row.float.toFixed(2)}
                      </Text>
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : null}

          <Card>
            <Text style={styles.listTitle}>By account</Text>
            <Text style={styles.pendingHint}>Per-terminal close, partial %, SL, and pending cancel.</Text>
            <PositionsByAccount
              buckets={accountBuckets}
              closingTicket={closingTicket}
              deletingPendingTicket={deletingPendingTicket}
              busyAccountId={busyAccountId}
              onModifyOpen={(row) => setModifyDraft(row)}
              onModifyPending={(row) => setModifyDraft(row)}
              onDeletePending={(row) => setPendingConfirm({ kind: 'one', row })}
              onCloseOpen={openClose}
              onCloseAllOpen={confirmCloseAccount}
              onPartialClose={confirmPartialCloseAccount}
              onDeleteAllPending={(bucket) => confirmDeleteAllPending([bucket.accountId])}
              onSetSl={(bucket) => {
                setBulkModifyScope({
                  accountIds: [bucket.accountId],
                  label: bucket.label,
                  count: bucket.openCount,
                });
                setBulkModifyOpen(true);
              }}
            />
          </Card>

          <Card>
            <Text style={styles.listTitle}>Combined list</Text>
            {sortedAll.length === 0 && !loading ? (
              <Text style={styles.empty}>No open positions on any connected account.</Text>
            ) : (
              <PositionsList
                rows={sortedAll}
                showAccount
                emptyLabel="No open positions"
                onManualClose={openClose}
                onModify={(row) => setModifyDraft(row)}
                closingTicket={closingTicket}
                movedKeys={movedKeys}
              />
            )}
          </Card>

          <Card>
            <Text style={styles.listTitle}>Limit & stop orders ({pendingOrders.length})</Text>
            <Text style={styles.pendingHint}>
              Pending queue from all connected MT5 accounts — modify entry/SL/TP or cancel on the broker.
            </Text>
            {pendingLoading && pendingOrders.length === 0 ? (
              <Text style={styles.empty}>Syncing pending orders…</Text>
            ) : (
              <>
                {pendingOrders.length > 0 ? (
                  <PrimaryButton
                    label="Delete all (all accounts)"
                    variant="danger"
                    disabled={busyAccountId !== null || deletingPendingTicket !== null}
                    onPress={() => confirmDeleteAllPending()}
                  />
                ) : null}
                <PendingOrdersList
                  rows={pendingOrders}
                  showAccount
                  deletingTicket={deletingPendingTicket}
                  onModify={(row) => setModifyDraft(row)}
                  onDelete={(row) => setPendingConfirm({ kind: 'one', row })}
                />
              </>
            )}
          </Card>
        </>
      )}
      <ClosePositionModal
        row={closeDraft}
        lots={closeLots}
        busy={closingTicket !== null && closeDraft !== null && closingTicket === closeDraft.ticket}
        onChangeLots={setCloseLots}
        onClose={() => {
          if (closingTicket === null) setCloseDraft(null);
        }}
        onConfirm={(volume) => void runClose(volume)}
      />
      <ModifyOrderModal
        row={modifyDraft}
        busy={modifyBusy}
        onClose={() => {
          if (!modifyBusy) setModifyDraft(null);
        }}
        onConfirm={(body) => void runModify(body)}
      />
      <BulkModifySlModal
        visible={bulkModifyOpen}
        positionCount={bulkModifyScope?.count ?? positions.length}
        scopeLabel={bulkModifyScope?.label}
        busy={bulkModifyBusy}
        onClose={() => {
          if (!bulkModifyBusy) {
            setBulkModifyOpen(false);
            setBulkModifyScope(null);
          }
        }}
        onConfirm={(sl, tp) => void runBulkModify(sl, tp)}
      />
      <ConfirmActionModal
        visible={pendingConfirm !== null}
        title={
          pendingConfirm?.kind === 'one'
            ? `Cancel #${pendingConfirm.row.ticket} ${pendingConfirm.row.symbol}?`
            : pendingConfirm?.kind === 'bulk'
              ? `Delete all ${pendingConfirm.count} pending order(s)?`
              : ''
        }
        message={
          pendingConfirm?.kind === 'one'
            ? `${pendingConfirm.row.side} · ${pendingConfirm.row.volume} lots · ${brokerAccountLabel(pendingConfirm.row)}`
            : pendingConfirm?.kind === 'bulk'
              ? `Cancel limit/stop orders on ${pendingConfirm.title}.`
              : ''
        }
        confirmLabel={pendingConfirm?.kind === 'bulk' ? 'Delete all' : 'Delete order'}
        cancelLabel="Keep"
        busy={
          pendingConfirm?.kind === 'one'
            ? deletingPendingTicket === pendingConfirm.row.ticket
            : busyAccountId !== null
        }
        onClose={() => {
          if (deletingPendingTicket === null && busyAccountId === null) setPendingConfirm(null);
        }}
        onConfirm={() => {
          if (!pendingConfirm) return;
          if (pendingConfirm.kind === 'one') {
            void runDeletePending(pendingConfirm.row).then(() => setPendingConfirm(null));
          } else {
            void runCancelPendingBulk(pendingConfirm.accountIds).then(() => setPendingConfirm(null));
          }
        }}
      />
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  tickStatus: { color: theme.muted, fontSize: 11, marginTop: 6 },
  stats: { color: theme.text, fontSize: 14, fontWeight: '600', marginBottom: 4 },
  statsSub: { color: theme.muted, fontSize: 12, marginTop: 4, marginBottom: 4 },
  listTitle: { color: theme.muted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase', marginBottom: 4 },
  pendingHint: { color: theme.quiet, fontSize: 11, lineHeight: 16, marginBottom: 6 },
  chipsScroll: { marginVertical: 4, maxHeight: 72 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: theme.panel,
    maxWidth: 168,
    justifyContent: 'center',
  },
  chipLabel: buttonLabelText('small', theme.text),
  chipMeta: { color: theme.muted, fontSize: 10, lineHeight: 14, marginTop: 2 },
  pos: { color: theme.mint, fontWeight: '700' },
  neg: { color: theme.red, fontWeight: '700' },
  empty: { color: theme.quiet, fontSize: 12 },
  error: { color: theme.red, fontSize: 12 },
  actionMsg: { color: theme.mint, fontSize: 12 },
  });
}
