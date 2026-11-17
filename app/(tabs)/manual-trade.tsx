import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { ClosePositionModal } from '@/components/ClosePositionModal';
import { ModifyOrderModal, type ModifyOrderRow } from '@/components/ModifyOrderModal';
import { ManualTradeLedger } from '@/components/ManualTradeLedger';
import { OpenPositionRow, useOpenPositions } from '@/components/open-positions';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { describePlanError } from '@/lib/plan-errors';
import { theme } from '@/constants/theme';
import {
  MT5_ORDER_TYPE_OPTIONS,
  Mt5OrderTypeValue,
  orderNeedsEntryPrice,
  orderNeedsStopLimitPrice,
} from '@/lib/mt5-order-types';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { VOLUME_LOT_PRESETS, VOLUME_PRESET_CUSTOM, volumePresetKey } from '@/lib/volume-lots';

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
  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [volume, setVolume] = useState('0.01');
  const [volumePreset, setVolumePreset] = useState('0.01');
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

  const {
    positions: allPositions,
    summary: positionsSummary,
    loading: positionsLoading,
    reload: reloadPositions,
  } = useOpenPositions(token, connectedMt5.length > 0, 12_000);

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
    if (preset !== VOLUME_PRESET_CUSTOM) setVolume(preset);
  }

  function onVolumeTextChange(text: string) {
    setVolume(text);
    setVolumePreset(volumePresetKey(text));
  }

  function openClose(row: OpenPositionRow) {
    setCloseDraft(row);
    setCloseLots(String(row.volume));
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

  async function submitOrder() {
    if (!token) return;
    setFormError('');
    setOutcomes([]);

    const parsedVolume = Number(volume);
    if (!Number.isFinite(parsedVolume) || parsedVolume < 0.01) {
      setFormError('Volume must be at least 0.01 lots.');
      return;
    }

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
    if (needsPrice && entry === undefined) {
      setFormError('Entry / trigger price is required for this order type.');
      return;
    }
    if (needsStopLimit && stopLimit === undefined) {
      setFormError('Stop-limit price is required.');
      return;
    }

    const sl = parseOptionalPrice(stopLoss);
    const tp = parseOptionalPrice(takeProfit);
    if (stopLoss.trim() && sl === undefined) {
      setFormError('Stop loss must be a positive number or empty.');
      return;
    }
    if (takeProfit.trim() && tp === undefined) {
      setFormError('Take profit must be a positive number or empty.');
      return;
    }

    const body: Record<string, unknown> = { symbol: sym, orderType, volume: parsedVolume };
    if (entry !== undefined) body.price = entry;
    if (stopLimit !== undefined) body.stopLimitPrice = stopLimit;
    if (sl !== undefined) body.stopLoss = sl;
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
            {!allConnected ? (
              <View style={styles.accountList}>
                {connectedMt5.map((a) => {
                  const on = Boolean(picked[a.id]);
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => toggleAccount(a.id)}
                      style={({ pressed }) => [styles.accountRow, pressed && { opacity: 0.85 }]}
                    >
                      <View style={[styles.checkbox, on && styles.checkboxOn]} />
                      <View style={styles.accountMeta}>
                        <Text style={styles.accountName}>{brokerAccountTitle(a)}</Text>
                        <Text style={styles.accountLogin}>Login {a.accountLogin}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.targetHint}>
                Will send to {connectedMt5.length} account{connectedMt5.length === 1 ? '' : 's'} on submit.
              </Text>
            )}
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
                  placeholderTextColor={theme.quiet}
                  autoCapitalize="characters"
                  maxLength={32}
                />
              </View>
              <View style={styles.orderCol}>
                <Text style={styles.label}>Volume (lots)</Text>
                <View style={styles.volumeInline}>
                  <View style={[styles.pickerWrap, styles.volumePicker]}>
                    <Picker
                      selectedValue={volumePreset}
                      onValueChange={onVolumePresetPick}
                      style={styles.picker}
                      dropdownIconColor={theme.muted}
                    >
                      {VOLUME_LOT_PRESETS.map((preset) => (
                        <Picker.Item key={preset} label={preset} value={preset} />
                      ))}
                      <Picker.Item label="…" value={VOLUME_PRESET_CUSTOM} />
                    </Picker>
                  </View>
                  <TextInput
                    style={[styles.input, styles.volumeInput]}
                    value={volume}
                    onChangeText={onVolumeTextChange}
                    keyboardType="decimal-pad"
                    placeholder="0.01"
                    placeholderTextColor={theme.quiet}
                  />
                </View>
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
                    placeholderTextColor={theme.quiet}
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
                      placeholderTextColor={theme.quiet}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
            <View style={styles.orderRow}>
              <View style={styles.orderCol}>
                <Text style={styles.label}>Stop loss</Text>
                <TextInput
                  style={styles.input}
                  value={stopLoss}
                  onChangeText={setStopLoss}
                  keyboardType="decimal-pad"
                  placeholder="Optional"
                  placeholderTextColor={theme.quiet}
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
                  placeholderTextColor={theme.quiet}
                />
              </View>
            </View>

            {formError ? <Text style={styles.error}>{formError}</Text> : null}

            <PrimaryButton
              label={busy ? 'Placing…' : 'Place order'}
              onPress={() => void submitOrder()}
              loading={busy}
              disabled={busy}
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
            onClosePosition={openClose}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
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
});