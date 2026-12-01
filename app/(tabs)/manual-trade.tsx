import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { ClosePositionModal } from '@/components/ClosePositionModal';
import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { ModifyOrderModal, type ModifyOrderRow } from '@/components/ModifyOrderModal';
import { ManualTradeLedger } from '@/components/ManualTradeLedger';
import { OpenPositionRow, useOpenPositions } from '@/components/open-positions';
import { ProfitProtectPicker } from '@/components/ProfitProtectPicker';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import type { ProfitProtectSettings } from '@/lib/profit-protect-types';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { describePlanError } from '@/lib/plan-errors';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';

import {
  MT5_ORDER_TYPE_OPTIONS,
  Mt5OrderTypeValue,
  orderNeedsEntryPrice,
  orderNeedsStopLimitPrice,
} from '@/lib/mt5-order-types';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { VOLUME_LOT_PRESETS, VOLUME_PRESET_CUSTOM, volumePresetKey } from '@/lib/volume-lots';
import { POSITIONS_POLL_MS } from '@/lib/positions-poll';

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};

type OrderExecution = {
  order?: number;
  deal?: number;
  price?: number;
  volume?: number;
  returnedStringCode?: string;
};

type BulkOrderRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ok: boolean;
  symbol?: string;
  side?: 'BUY' | 'SELL';
  execution?: OrderExecution;
  message?: string;
};

type BulkOrderResponse = {
  elapsedMs: number;
  outcomes: BulkOrderRow[];
};

type AccountOrderOutcome = {
  accountId: string;
  label: string;
  ok: boolean;
  detail: string;
};

const DEFAULT_SYMBOL = 'XAUUSD';

function parseOptionalPrice(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

export default function ManualTradeScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [defaultVolume, setDefaultVolume] = useState('0.01');
  const [volumePreset, setVolumePreset] = useState('0.01');
  const [volumesByAccount, setVolumesByAccount] = useState<Record<string, string>>({});
  const [orderType, setOrderType] = useState<Mt5OrderTypeValue>('MARKET_BUY');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLimitPrice, setStopLimitPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');

  const needsPrice = orderNeedsEntryPrice(orderType);
  const needsStopLimit = orderNeedsStopLimitPrice(orderType);

  const [allConnected, setAllConnected] = useState(true);
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [outcomes, setOutcomes] = useState<AccountOrderOutcome[]>([]);
  const [lastElapsedMs, setLastElapsedMs] = useState<number | null>(null);

  const connectedMt5 = useMemo(
    () => accounts.filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED'),
    [accounts],
  );

  const targetIds = useMemo(() => {
    if (allConnected) return connectedMt5.map((a) => a.id);
    return connectedMt5.filter((a) => picked[a.id]).map((a) => a.id);
  }, [allConnected, connectedMt5, picked]);

  const targetIdSet = useMemo(() => new Set(targetIds), [targetIds]);

  const warmTickTargets = useMemo(
    () => connectedMt5.map((account) => ({ accountId: account.id, symbol: symbol.trim() || 'XAUUSD' })),
    [connectedMt5, symbol],
  );

  const {
    positions: allPositions,
    summary: positionsSummary,
    loading: positionsLoading,
    reload: reloadPositions,
  } = useOpenPositions(token, connectedMt5.length > 0, POSITIONS_POLL_MS, warmTickTargets);

  const visiblePositions = useMemo(
    () => allPositions.filter((p) => targetIdSet.has(p.accountId)),
    [allPositions, targetIdSet],
  );

  const [closingTicket, setClosingTicket] = useState<number | null>(null);
  const [closeDraft, setCloseDraft] = useState<OpenPositionRow | null>(null);
  const [closeLots, setCloseLots] = useState('');
  const [closeAllBusy, setCloseAllBusy] = useState(false);
  const [closeMsg, setCloseMsg] = useState('');
  const [modifyDraft, setModifyDraft] = useState<ModifyOrderRow | null>(null);
  const [modifyBusy, setModifyBusy] = useState(false);
  const [modifyMsg, setModifyMsg] = useState('');
  const [deletingPendingTicket, setDeletingPendingTicket] = useState<number | null>(null);
  const [pendingDeleteTarget, setPendingDeleteTarget] = useState<ModifyOrderRow | null>(null);
  const [profitProtectBusy, setProfitProtectBusy] = useState(false);
  const [profitProtectMsg, setProfitProtectMsg] = useState('');
  const [pendingOrders, setPendingOrders] = useState<ModifyOrderRow[]>([]);
  const [tradeHistory, setTradeHistory] = useState<
    Array<{
      accountId: string;
      ticket: number;
      symbol: string;
      side: 'BUY' | 'SELL';
      volume: number;
      priceOpen: number;
      profit?: number;
      closedAt?: number;
    }>
  >([]);
  const [historyByAccount, setHistoryByAccount] = useState<
    Array<{ accountId: string; accountLogin: string; brokerName: string; tradeCount: number; realizedProfit: number }>
  >([]);

  const loadLedger = useCallback(async () => {
    if (!token || connectedMt5.length === 0) {
      setPendingOrders([]);
      setTradeHistory([]);
      setHistoryByAccount([]);
      return;
    }
    try {
      const [pendingPayload, historyPayload] = await Promise.all([
        apiFetch<{ orders: ModifyOrderRow[] }>('/brokers/accounts/pending-orders', { token, skipLoader: true }),
        apiFetch<{
          trades: typeof tradeHistory;
          summary?: { byAccount?: typeof historyByAccount };
        }>('/brokers/accounts/trade-history?pageSize=80', { token, skipLoader: true }),
      ]);
      setPendingOrders(Array.isArray(pendingPayload.orders) ? pendingPayload.orders : []);
      setTradeHistory(Array.isArray(historyPayload.trades) ? historyPayload.trades : []);
      setHistoryByAccount(historyPayload.summary?.byAccount ?? []);
    } catch {
      /* silent poll */
    }
  }, [token, connectedMt5.length]);

  useEffect(() => {
    void loadLedger();
    const t = setInterval(() => void loadLedger(), 15_000);
    return () => clearInterval(t);
  }, [loadLedger]);

  const visiblePending = useMemo(
    () => pendingOrders.filter((p) => targetIdSet.has(p.accountId)),
    [pendingOrders, targetIdSet],
  );
  const visibleHistory = useMemo(
    () => tradeHistory.filter((p) => targetIdSet.has(p.accountId)),
    [tradeHistory, targetIdSet],
  );
  const visibleHistoryPnl = useMemo(
    () => historyByAccount.filter((p) => targetIdSet.has(p.accountId)),
    [historyByAccount, targetIdSet],
  );

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    setLoadError('');
    try {
      const data = await apiFetch<BrokerAccount[]>('/brokers/accounts', { token });
      setAccounts(data);
      setPicked((prev) => {
        const next = { ...prev };
        for (const a of data) {
          if (a.platform === 'MT5' && a.connectionStatus === 'CONNECTED' && next[a.id] === undefined) {
            next[a.id] = true;
          }
        }
        return next;
      });
      setVolumesByAccount((prev) => {
        const next = { ...prev };
        for (const a of data) {
          if (a.platform === 'MT5' && a.connectionStatus === 'CONNECTED' && next[a.id] === undefined) {
            next[a.id] = defaultVolume;
          }
        }
        return next;
      });
    } catch (e) {
      setLoadError(describePlanError(e, 'Could not load accounts'));
    }
  }, [token]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  async function onRefresh() {
    setRefreshing(true);
    await loadAccounts();
    setRefreshing(false);
  }

  function toggleAccount(id: string) {
    setPicked((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function onVolumePresetPick(preset: string) {
    setVolumePreset(preset);
    if (preset !== VOLUME_PRESET_CUSTOM) setDefaultVolume(preset);
  }

  function onDefaultVolumeChange(text: string) {
    setDefaultVolume(text);
    setVolumePreset(volumePresetKey(text));
  }

  function applyDefaultToAll() {
    setVolumesByAccount((prev) => {
      const next = { ...prev };
      for (const a of connectedMt5) next[a.id] = defaultVolume;
      return next;
    });
  }

  function parseVolumeForAccount(accountId: string): number | undefined {
    const raw = (volumesByAccount[accountId] ?? defaultVolume).trim();
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0.01) return undefined;
    return n;
  }

  function openClose(row: OpenPositionRow) {
    setCloseDraft(row);
    setCloseLots('');
  }

  async function runModify(body: { ticket: number; price?: number; stopLoss?: number; takeProfit?: number }) {
    if (!token || !modifyDraft) return;
    setModifyBusy(true);
    setModifyMsg('');
    try {
      await apiFetch(`/brokers/accounts/${modifyDraft.accountId}/modify-order`, {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify(body),
      });
      setModifyMsg(`Modified #${modifyDraft.ticket}.`);
      setModifyDraft(null);
      await Promise.all([reloadPositions(true), loadLedger()]);
    } catch (e) {
      setModifyMsg(e instanceof ApiError ? e.message : 'Modify failed');
    } finally {
      setModifyBusy(false);
    }
  }

  async function applyProfitProtect(settings: ProfitProtectSettings) {
    if (!token || targetIds.length === 0) return;
    setProfitProtectBusy(true);
    setProfitProtectMsg('');
    try {
      const payload = await apiFetch<{ updated: number }>('/brokers/accounts/manual-profit-protect/bulk', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ accountIds: targetIds, profitProtect: settings }),
      });
      setProfitProtectMsg(
        settings.enabled
          ? `Applied on ${payload.updated ?? targetIds.length} account(s).`
          : `Disabled on ${payload.updated ?? targetIds.length} account(s).`,
      );
    } catch (e) {
      setProfitProtectMsg(e instanceof ApiError ? e.message : 'Could not save profit protection');
    } finally {
      setProfitProtectBusy(false);
    }
  }

  async function runClose(volume: number) {
    if (!token || !closeDraft) return;
    const row = closeDraft;
    setClosingTicket(row.ticket);
    setCloseMsg('');
    try {
      await apiFetch(`/brokers/accounts/${row.accountId}/close-position`, {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify({ ticket: row.ticket, volume }),
      });
      setCloseMsg(volume === 0 ? `Closed full #${row.ticket}.` : `Closed ${volume} lots on #${row.ticket}.`);
      setCloseDraft(null);
      await reloadPositions(true);
    } catch (e) {
      setCloseMsg(e instanceof ApiError ? e.message : 'Close failed');
    } finally {
      setClosingTicket(null);
    }
  }

  function confirmDeletePending(row: ModifyOrderRow) {
    setPendingDeleteTarget(row);
  }

  async function runDeletePending(row: ModifyOrderRow) {
    if (!token) return;
    setDeletingPendingTicket(row.ticket);
    setModifyMsg('');
    try {
      await apiFetch(`/brokers/accounts/${row.accountId}/close-position`, {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify({ ticket: row.ticket, volume: 0 }),
      });
      setModifyMsg(`Deleted pending #${row.ticket}.`);
      await loadLedger();
    } catch (e) {
      setModifyMsg(e instanceof ApiError ? e.message : 'Could not delete order');
    } finally {
      setDeletingPendingTicket(null);
    }
  }

  function confirmCloseAll() {
    if (visiblePositions.length === 0) return;
    Alert.alert(
      'Close all positions',
      `Close ${visiblePositions.length} position(s) on targeted accounts at market?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close all',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              if (!token) return;
              setCloseAllBusy(true);
              setCloseMsg('');
              try {
                const body: Record<string, unknown> = {};
                if (!allConnected) body.accountIds = targetIds;
                const payload = await apiFetch<{ outcomes: { ok: boolean }[]; elapsedMs: number }>(
                  '/brokers/accounts/close-positions/bulk',
                  {
                    method: 'POST',
                    token,
                    skipLoader: true,
                    body: JSON.stringify(body),
                  },
                );
                const ok = payload.outcomes.filter((o) => o.ok).length;
                setCloseMsg(`Closed ${ok} in ${(payload.elapsedMs / 1000).toFixed(2)}s`);
                await reloadPositions(true);
              } catch (e) {
                setCloseMsg(e instanceof ApiError ? e.message : 'Bulk close failed');
              } finally {
                setCloseAllBusy(false);
              }
            })();
          },
        },
      ],
    );
  }

  async function submitOrder(quickOrderType?: Mt5OrderTypeValue) {
    if (!token) return;
    setFormError('');
    setOutcomes([]);

    const activeOrderType = quickOrderType ?? orderType;
    const needsPriceQuick = orderNeedsEntryPrice(activeOrderType);
    const needsStopLimitQuick = orderNeedsStopLimitPrice(activeOrderType);

    const sym = symbol.trim();
    if (!sym) {
      setFormError('Symbol is required.');
      return;
    }

    if (targetIds.length === 0) {
      setFormError(allConnected ? 'No connected MT5 accounts.' : 'Select at least one connected account.');
      return;
    }

    const entry = parseOptionalPrice(entryPrice);
    const stopLimit = parseOptionalPrice(stopLimitPrice);
    const accountVolumes: Array<{ accountId: string; volume: number }> = [];
    for (const id of targetIds) {
      const vol = parseVolumeForAccount(id);
      if (vol === undefined) {
        setFormError('Each account needs at least 0.01 lots.');
        return;
      }
      accountVolumes.push({ accountId: id, volume: vol });
    }
    const fallbackVolume = accountVolumes[0]?.volume ?? Number(defaultVolume);

    if (needsPriceQuick && entry === undefined) {
      setFormError('Entry / trigger price is required for this order type.');
      return;
    }
    if (needsStopLimitQuick && stopLimit === undefined) {
      setFormError('Stop-limit price is required.');
      return;
    }

    const sl = parseOptionalPrice(stopLoss);
    const tp = parseOptionalPrice(takeProfit);
    if (sl === undefined) {
      setFormError('Stop loss is required (positive price level).');
      return;
    }
    if (takeProfit.trim() && tp === undefined) {
      setFormError('Take profit must be a positive number or empty.');
      return;
    }

    const body: Record<string, unknown> = {
      symbol: sym,
      orderType: activeOrderType,
      volume: fallbackVolume,
      accountVolumes,
    };
    if (entry !== undefined) body.price = entry;
    if (stopLimit !== undefined) body.stopLimitPrice = stopLimit;
    body.stopLoss = sl;
    if (tp !== undefined) body.takeProfit = tp;
    if (!allConnected) body.accountIds = targetIds;

    setBusy(true);
    setLastElapsedMs(null);

    let results: AccountOrderOutcome[] = [];
    try {
      const payload = await apiFetch<BulkOrderResponse>('/brokers/accounts/orders/bulk', {
        method: 'POST',
        token,
        skipLoader: true,
        body: JSON.stringify(body),
      });
      setLastElapsedMs(payload.elapsedMs);
      results = payload.outcomes.map((row) => {
        const label = brokerAccountLabel(row);
        if (!row.ok) {
          return { accountId: row.accountId, label, ok: false, detail: row.message ?? 'Order failed' };
        }
        const price = row.execution?.price;
        const ticket = row.execution?.order;
        const code = row.execution?.returnedStringCode ?? 'DONE';
        const detail =
          price != null && ticket != null
            ? `${row.side} @ ${price} · ticket ${ticket} · ${code}`
            : `${row.side} ${row.symbol} · ${code}`;
        return { accountId: row.accountId, label, ok: true, detail };
      });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Order failed';
      setFormError(msg);
      setBusy(false);
      return;
    }

    setOutcomes(results);
    setBusy(false);

    const failed = results.filter((r) => !r.ok).length;
    if (failed === results.length) {
      setFormError('No orders were placed. Check account connection and symbol name.');
    } else if (failed > 0) {
      setFormError(`${failed} of ${results.length} accounts failed — see details below.`);
    }
  }

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void onRefresh()}>
      <PlanUsageBanner />
      <Eyebrow>ONE FORM · UP TO 5 MT5</Eyebrow>
      <Title>Multi-account manual trade</Title>
      <Hint>
        Step 1 — pick accounts. Step 2 — order details &amp; submit. Step 3 — Live book tabs for open, pending &amp;
        history.
      </Hint>

      {loadError ? <Text style={styles.error}>{loadError}</Text> : null}

      {connectedMt5.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>No connected MT5 accounts</Text>
          <Hint>Open the menu (☰) → Broker accounts to connect MT5, then pull to refresh here.</Hint>
        </Card>
      ) : (
        <>
          <Card>
            <Text style={styles.sectionLabel}>Accounts ({connectedMt5.length} connected)</Text>
            <Pressable
              onPress={() => setAllConnected((v) => !v)}
              style={({ pressed }) => [styles.modeRow, pressed && { opacity: 0.85 }]}
            >
              <View style={[styles.checkbox, allConnected && styles.checkboxOn]} />
              <Text style={styles.modeText}>Place on all connected accounts</Text>
            </Pressable>
            <View style={styles.volumeInline}>
              <View style={[styles.pickerWrap, styles.volumePicker]}>
                <Picker selectedValue={volumePreset} onValueChange={onVolumePresetPick} style={styles.picker}>
                  {VOLUME_LOT_PRESETS.map((preset) => (
                    <Picker.Item key={preset} label={preset} value={preset} />
                  ))}
                  <Picker.Item label="…" value={VOLUME_PRESET_CUSTOM} />
                </Picker>
              </View>
              <TextInput
                style={[styles.input, styles.volumeInput]}
                value={defaultVolume}
                onChangeText={onDefaultVolumeChange}
                keyboardType="decimal-pad"
                placeholder="Default lots"
                placeholderTextColor={colors.quiet}
              />
            </View>
            <Pressable onPress={applyDefaultToAll} style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.85 }]}>
              <Text style={styles.linkBtnText}>Apply default lots to all accounts</Text>
            </Pressable>
            <View style={styles.accountList}>
              {connectedMt5.map((a) => {
                const on = allConnected || Boolean(picked[a.id]);
                return (
                  <View key={a.id} style={[styles.accountRow, !on && { opacity: 0.45 }]}>
                    {!allConnected ? (
                      <Pressable onPress={() => toggleAccount(a.id)} style={styles.accountPick}>
                        <View style={[styles.checkbox, picked[a.id] && styles.checkboxOn]} />
                      </Pressable>
                    ) : null}
                    <View style={styles.accountMeta}>
                      <Text style={styles.accountName}>{brokerAccountTitle(a)}</Text>
                      <Text style={styles.accountLogin}>Login {a.accountLogin}</Text>
                    </View>
                    <TextInput
                      style={styles.lotsInput}
                      value={volumesByAccount[a.id] ?? defaultVolume}
                      onChangeText={(t) => setVolumesByAccount((p) => ({ ...p, [a.id]: t }))}
                      keyboardType="decimal-pad"
                      placeholder="Lots"
                      placeholderTextColor={colors.quiet}
                    />
                  </View>
                );
              })}
            </View>
            <Text style={styles.targetHint}>
              One click places on {targetIds.length} account{targetIds.length === 1 ? '' : 's'}.
            </Text>
          </Card>

          <Card>
            <ProfitProtectPicker
              selectedAccountCount={targetIds.length}
              busy={profitProtectBusy}
              statusMessage={profitProtectMsg}
              onApply={applyProfitProtect}
            />
          </Card>

          <Card>
            <Text style={styles.sectionLabel}>Order</Text>
            <Text style={styles.label}>Order type</Text>
            <View style={styles.pickerWrap}>
              <Picker
                selectedValue={orderType}
                onValueChange={(v) => setOrderType(v as Mt5OrderTypeValue)}
                style={styles.picker}
              >
                {MT5_ORDER_TYPE_OPTIONS.map((opt) => (
                  <Picker.Item key={opt.value} label={opt.label} value={opt.value} />
                ))}
              </Picker>
            </View>
            <View style={styles.orderRow}>
              <View style={styles.orderCol}>
                <Text style={styles.label}>Symbol</Text>
                <TextInput
                  style={styles.input}
                  value={symbol}
                  onChangeText={setSymbol}
                  placeholder="XAUUSD"
                  placeholderTextColor={colors.quiet}
                  autoCapitalize="characters"
                  maxLength={32}
                />
              </View>
            </View>
            {needsPrice ? (
              <View style={styles.orderRow}>
                <View style={styles.orderCol}>
                  <Text style={styles.label}>{needsStopLimit ? 'Trigger price' : 'Entry price'}</Text>
                  <TextInput
                    style={styles.input}
                    value={entryPrice}
                    onChangeText={setEntryPrice}
                    keyboardType="decimal-pad"
                    placeholder="Required"
                    placeholderTextColor={colors.quiet}
                  />
                </View>
                {needsStopLimit ? (
                  <View style={styles.orderCol}>
                    <Text style={styles.label}>Stop-limit price</Text>
                    <TextInput
                      style={styles.input}
                      value={stopLimitPrice}
                      onChangeText={setStopLimitPrice}
                      keyboardType="decimal-pad"
                      placeholder="Required"
                      placeholderTextColor={colors.quiet}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
            <View style={styles.orderRow}>
              <View style={styles.orderCol}>
                <Text style={styles.label}>Stop loss (required)</Text>
                <TextInput
                  style={styles.input}
                  value={stopLoss}
                  onChangeText={setStopLoss}
                  keyboardType="decimal-pad"
                  placeholder="Required"
                  placeholderTextColor={colors.quiet}
                />
              </View>
              <View style={styles.orderCol}>
                <Text style={styles.label}>Take profit</Text>
                <TextInput
                  style={styles.input}
                  value={takeProfit}
                  onChangeText={setTakeProfit}
                  keyboardType="decimal-pad"
                  placeholder="Optional"
                  placeholderTextColor={colors.quiet}
                />
              </View>
            </View>

            {formError ? <Text style={styles.error}>{formError}</Text> : null}

            <PrimaryButton
              label={busy ? 'Placing…' : `Place on all (${orderType.replace(/_/g, ' ')})`}
              onPress={() => void submitOrder()}
              loading={busy}
              disabled={busy || targetIds.length === 0}
            />
            <Text style={styles.targetHint}>
              Targets: {targetIds.length} account{targetIds.length === 1 ? '' : 's'}
            </Text>
          </Card>

          {lastElapsedMs != null && outcomes.length > 0 ? (
            <Text style={styles.elapsedOk}>
              {outcomes.filter((r) => r.ok).length} order(s) in {(lastElapsedMs / 1000).toFixed(2)}s · parallel
            </Text>
          ) : null}

          {outcomes.length > 0 ? (
            <Card>
              <Text style={styles.sectionLabel}>Results</Text>
              {outcomes.map((row) => (
                <View key={row.accountId} style={styles.resultRow}>
                  <Text style={styles.accountName}>{row.label}</Text>
                  <Text style={row.ok ? styles.resultOk : styles.resultFail}>{row.detail}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          <ManualTradeLedger
            openRows={visiblePositions}
            pendingRows={visiblePending}
            historyRows={visibleHistory}
            historyPnl={visibleHistoryPnl}
            positionsLoading={positionsLoading}
            ownerEmail={positionsSummary?.ownerEmail}
            closeMsg={closeMsg}
            modifyMsg={modifyMsg}
            onModifyOpen={(row) => setModifyDraft({ ...row, pending: false })}
            onModifyPending={(row) => setModifyDraft(row)}
            onDeletePending={confirmDeletePending}
            onClosePosition={openClose}
            deletingPendingTicket={deletingPendingTicket}
            onCloseAll={confirmCloseAll}
            closeAllBusy={closeAllBusy}
            closingTicket={closingTicket}
          />
        </>
      )}
      <ModifyOrderModal
        row={modifyDraft}
        busy={modifyBusy}
        onClose={() => {
          if (!modifyBusy) setModifyDraft(null);
        }}
        onConfirm={(body) => void runModify(body)}
      />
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
      <ConfirmActionModal
        visible={pendingDeleteTarget !== null}
        title={
          pendingDeleteTarget
            ? `Cancel #${pendingDeleteTarget.ticket} ${pendingDeleteTarget.symbol}?`
            : ''
        }
        message={
          pendingDeleteTarget
            ? `${pendingDeleteTarget.side} · ${pendingDeleteTarget.volume} lots · ${brokerAccountLabel(pendingDeleteTarget)}`
            : ''
        }
        confirmLabel="Delete order"
        cancelLabel="Keep"
        busy={pendingDeleteTarget !== null && deletingPendingTicket === pendingDeleteTarget.ticket}
        onClose={() => {
          if (deletingPendingTicket === null) setPendingDeleteTarget(null);
        }}
        onConfirm={() => {
          if (!pendingDeleteTarget) return;
          void runDeletePending(pendingDeleteTarget).then(() => setPendingDeleteTarget(null));
        }}
      />
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  sectionLabel: { color: theme.text, fontSize: 14, fontWeight: '600' },
  label: { color: theme.muted, fontSize: 12, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    backgroundColor: '#111614',
    fontSize: 14,
    marginTop: 4,
  },
  error: { color: theme.red, fontSize: 12, lineHeight: 18, marginTop: 6 },
  emptyTitle: { color: theme.text, fontSize: 14, fontWeight: '600' },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  modeText: { color: theme.text, fontSize: 14, flex: 1 },
  accountList: { marginTop: 10, gap: 8 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accountMeta: { flex: 1 },
  accountName: { color: theme.text, fontSize: 14, fontWeight: '600' },
  accountLogin: { color: theme.muted, fontSize: 12, marginTop: 2 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: '#111614',
  },
  checkboxOn: {
    borderColor: theme.mint,
    backgroundColor: theme.mintDim,
  },
  targetHint: { color: theme.quiet, fontSize: 11, marginTop: 6, lineHeight: 16 },
  sideRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  resultRow: {
    borderTopWidth: 1,
    borderTopColor: theme.line,
    paddingTop: 10,
    marginTop: 10,
    gap: 4,
  },
  resultOk: { color: theme.mint, fontSize: 12, lineHeight: 18 },
  resultFail: { color: theme.red, fontSize: 12, lineHeight: 18 },
  pickerWrap: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#111614',
    marginTop: 4,
  },
  picker: { color: theme.text },
  orderRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  orderCol: { flex: 1, minWidth: 0 },
  volumeInline: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  volumePicker: { flex: 1, marginTop: 4 },
  volumeInput: { flex: 1, marginTop: 4 },
  elapsedOk: { color: theme.mint, fontSize: 12, fontWeight: '600', lineHeight: 18 },
  lotsInput: {
    width: 64,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    color: theme.text,
    backgroundColor: '#111614',
    fontSize: 13,
    textAlign: 'center',
  },
  accountPick: { padding: 2 },
  linkBtn: { marginTop: 8, alignSelf: 'flex-start' },
  linkBtnText: { color: theme.mint, fontSize: 12, fontWeight: '600' },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  });
}
