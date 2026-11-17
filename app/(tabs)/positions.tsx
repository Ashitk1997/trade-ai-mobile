import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ClosePositionModal } from '@/components/ClosePositionModal';
import { OpenPositionRow, PositionsList, useOpenPositions } from '@/components/open-positions';
import { PlanUsageBanner } from '@/components/PlanUsageBanner';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { theme } from '@/constants/theme';

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};

export default function PositionsScreen() {
  const { token } = useAuth();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [listError, setListError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [closingTicket, setClosingTicket] = useState<number | null>(null);
  const [closeDraft, setCloseDraft] = useState<OpenPositionRow | null>(null);
  const [closeLots, setCloseLots] = useState('');

  const connected = useMemo(
    () => accounts.filter((a) => a.connectionStatus === 'CONNECTED'),
    [accounts],
  );

  const { positions, summary, loading, refreshing, error, movedKeys, reload } = useOpenPositions(
    token,
    connected.length > 0,
    10_000,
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

  const sortedAll = useMemo(
    () => [...positions].sort((a, b) => a.ticket - b.ticket || a.accountId.localeCompare(b.accountId)),
    [positions],
  );

  const perAccount = useMemo(() => {
    const map = new Map<string, { label: string; count: number; float: number }>();
    for (const row of positions) {
      const prev = map.get(row.accountId) ?? {
        label: brokerAccountLabel(row),
        count: 0,
        float: 0,
      };
      prev.count += 1;
      prev.float += row.profit ?? 0;
      map.set(row.accountId, prev);
    }
    for (const a of connected) {
      if (!map.has(a.id)) {
        map.set(a.id, { label: brokerAccountLabel(a), count: 0, float: 0 });
      }
    }
    return [...map.values()];
  }, [positions, connected]);

  const totalFloat = summary?.totalFloatingProfit ?? positions.reduce((s, r) => s + (r.profit ?? 0), 0);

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
    setCloseLots(String(row.volume));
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
      }}
    >
      <View>
        <Eyebrow>LIVE FROM MT5</Eyebrow>
        <Title>All positions</Title>
        <Hint>Pull down to refresh — only P/L and open trades update; list order stays by ticket.</Hint>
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
              <PrimaryButton
                label={closingTicket === -1 ? 'Closing all…' : `Close all (${positions.length})`}
                variant="danger"
                loading={closingTicket === -1}
                disabled={closingTicket !== null || refreshing}
                onPress={confirmCloseAll}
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
                      {row.count} ·{' '}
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
            <Text style={styles.listTitle}>Combined list</Text>
            {sortedAll.length === 0 && !loading ? (
              <Text style={styles.empty}>No open positions on any connected account.</Text>
            ) : (
              <PositionsList
                rows={sortedAll}
                showAccount
                emptyLabel="No open positions"
                onManualClose={openClose}
                closingTicket={closingTicket}
                movedKeys={movedKeys}
              />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { color: theme.text, fontSize: 14, fontWeight: '600', marginBottom: 4 },
  statsSub: { color: theme.muted, fontSize: 12, marginTop: 4, marginBottom: 4 },
  listTitle: { color: theme.muted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase', marginBottom: 4 },
  chipsScroll: { marginVertical: 4, maxHeight: 72 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: '#141a17',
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