import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/ui';
import { IndiaPnlCard } from '@/components/IndiaPnlCard';
import { MyResults } from '@/components/MyResults';
import { useMarketMode } from '@/lib/market-choice';
import { PositionsList, useOpenPositions } from '@/components/open-positions';
import { StrategyPerformance } from '@/components/StrategyPerformance';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { POSITIONS_POLL_MS } from '@/lib/positions-poll';

/** `#rrggbb` with opacity; anything else becomes transparent, so a glow never turns into a solid shape. */
const alpha = (color: string, amount: number) => (/^#[0-9a-f]{6}$/i.test(color)
  ? color + Math.round(Math.min(1, Math.max(0, amount)) * 255).toString(16).padStart(2, '0') : 'transparent');

/** Symbol of the account currency; forex accounts are in dollars unless the broker says otherwise. */
const CURRENCY_SYMBOL: Record<string, string> = { USD: '$', USC: '¢', EUR: '€', GBP: '£', INR: '₹', JPY: '¥', AUD: 'A$', CAD: 'C$' };

type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  brokerName: string;
  accountLogin: string;
  displayName?: string;
  connectionStatus: string;
};

/** Home: forex and India with both plans, India only with an India-only plan (no forex screens), else forex. */
export default function DashboardTab() {
  return useMarketMode() === 'india' ? <IndiaDashboard /> : <DashboardScreen />;
}

function IndiaDashboard() {
  const { colors } = useAppTheme();
  return (
    <Screen scroll>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={[styles.eyebrow, { color: colors.accent }]}>TRADING OVERVIEW</Text>
          <Text style={[styles.title, { color: colors.text }]}>Dashboard</Text>
        </View>
      </View>
      <IndiaPnlCard />
      <MyResults />
      <StrategyPerformance indiaOnly />
    </Screen>
  );
}

function DashboardScreen() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [accountId, setAccountId] = useState('all');
  const [accountError, setAccountError] = useState('');
  const [selectedSummary, setSelectedSummary] = useState<{ totalBalance?: number; totalEquity?: number; currency?: string } | null>(null);
  const connectedAccounts = useMemo(() => accounts.filter((account) => account.connectionStatus === 'CONNECTED'), [accounts]);
  const warmTickTargets = useMemo(
    () => connectedAccounts.map((account) => ({ accountId: account.id, symbol: 'XAUUSD' })),
    [connectedAccounts],
  );
  const { positions, summary, loading, refreshing, error, tickLive, reload } = useOpenPositions(
    token,
    connectedAccounts.length > 0,
    POSITIONS_POLL_MS,
    warmTickTargets,
  );

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    try {
      const rows = await apiFetch<BrokerAccount[]>('/brokers/accounts', { token, skipLoader: true });
      setAccounts(rows);
      setAccountError('');
    } catch (e) {
      setAccountError(e instanceof Error ? e.message : 'Could not load accounts');
    }
  }, [token]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (!token || accountId === 'all') {
      setSelectedSummary(null);
      return;
    }
    let active = true;
    void apiFetch<{ summary?: { totalBalance?: number; totalEquity?: number; currency?: string } }>(
      `/brokers/accounts/${accountId}/positions`,
      { token, skipLoader: true },
    ).then((data) => {
      if (active) setSelectedSummary(data.summary ?? null);
    }).catch(() => {
      if (active) setSelectedSummary(null);
    });
    return () => { active = false; };
  }, [accountId, token]);

  const visiblePositions = useMemo(
    () => accountId === 'all' ? positions : positions.filter((position) => position.accountId === accountId),
    [accountId, positions],
  );
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const floating = accountId === 'all'
    ? summary?.totalFloatingProfit ?? positions.reduce((total, row) => total + (row.profit ?? 0), 0)
    : visiblePositions.reduce((total, row) => total + (row.profit ?? 0), 0);

  const equity = accountId === 'all' ? summary?.totalEquity : selectedSummary?.totalEquity;
  const balance = accountId === 'all' ? summary?.totalBalance : selectedSummary?.totalBalance;
  const currency = (summary?.currency ?? selectedSummary?.currency ?? 'USD').toUpperCase();
  const symbol = CURRENCY_SYMBOL[currency];
  const up = floating >= 0;
  const pnlColor = up ? colors.accent : colors.danger;
  /** Floating P/L as a share of the balance, when the balance is known. */
  const pnlPct = balance ? (floating / balance) * 100 : undefined;
  const inProfit = visiblePositions.filter((row) => (row.profit ?? 0) > 0).length;
  const buys = visiblePositions.filter((row) => row.side === 'BUY').length;
  const connectedCount = accountId === 'all' ? connectedAccounts.length : selectedAccount?.connectionStatus === 'CONNECTED' ? 1 : 0;
  const refresh = () => { void loadAccounts(); void reload(false); };
  const money = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  return (
    <Screen scroll refreshing={refreshing} onRefresh={refresh}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={[styles.eyebrow, { color: colors.accent }]}>TRADING OVERVIEW</Text>
          <Text style={[styles.title, { color: colors.text }]}>Dashboard</Text>
        </View>
        <View style={[styles.livePill, { borderColor: alpha(tickLive ? colors.accent : colors.muted, 0.4), backgroundColor: alpha(tickLive ? colors.accent : colors.muted, 0.1) }]}>
          <View style={[styles.liveDot, { backgroundColor: tickLive ? colors.accent : colors.muted }]} />
          <Text style={[styles.liveText, { color: tickLive ? colors.accent : colors.muted }]}>{tickLive ? 'LIVE' : 'SYNCED'}</Text>
        </View>
      </View>

      <View style={[styles.hero, { backgroundColor: colors.panel, borderColor: alpha(pnlColor, 0.35) }]}>
        <View style={[styles.glowA, { backgroundColor: alpha(pnlColor, 0.14) }]} />
        <View style={[styles.glowB, { backgroundColor: alpha(colors.accent, 0.07) }]} />
        <Text style={[styles.heroLabel, { color: colors.muted }]}>
          {accountId === 'all' ? 'FOREX · TOTAL FLOATING P/L' : 'FOREX · ACCOUNT FLOATING P/L'}
        </Text>
        <View style={styles.heroRow}>
          <Text style={[styles.heroValue, { color: pnlColor }]} numberOfLines={1} adjustsFontSizeToFit>
            {up ? '+' : '−'}{symbol ?? ''}{money(Math.abs(floating))}
          </Text>
          {symbol ? null : <Text style={[styles.heroCurrency, { color: colors.muted }]}>{currency}</Text>}
        </View>
        {pnlPct !== undefined ? (
          <View style={[styles.pctChip, { backgroundColor: alpha(pnlColor, 0.14) }]}>
            <Text style={[styles.pctText, { color: pnlColor }]}>{up ? '▲' : '▼'} {Math.abs(pnlPct).toFixed(2)}% of balance</Text>
          </View>
        ) : null}
        <View style={[styles.heroSplit, { borderTopColor: alpha(colors.line, 0.9) }]}>
          <View style={styles.flex}>
            <Text style={[styles.splitLabel, { color: colors.quiet }]}>Equity</Text>
            <Text style={[styles.splitValue, { color: colors.text }]}>{equity === undefined ? '—' : `${symbol ?? ''}${money(equity)}`}</Text>
          </View>
          <View style={[styles.splitDivider, { backgroundColor: colors.line }]} />
          <View style={styles.flex}>
            <Text style={[styles.splitLabel, { color: colors.quiet }]}>Balance</Text>
            <Text style={[styles.splitValue, { color: colors.text }]}>{balance === undefined ? '—' : `${symbol ?? ''}${money(balance)}`}</Text>
          </View>
        </View>
        {loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}
      </View>

      <IndiaPnlCard />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsBar} contentContainerStyle={styles.chips}>
        {[{ id: 'all', label: `All accounts · ${accounts.length}`, connected: connectedAccounts.length > 0 },
          ...accounts.map((account) => ({ id: account.id, label: brokerAccountLabel(account), connected: account.connectionStatus === 'CONNECTED' }))]
          .map((chip) => {
            const on = chip.id === accountId;
            return (
              <Pressable
                key={chip.id} accessibilityRole="button" accessibilityState={{ selected: on }}
                onPress={() => setAccountId(chip.id)}
                style={[styles.chip, { borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentDim : colors.panel }]}
              >
                <View style={[styles.chipDot, { backgroundColor: chip.connected ? colors.accent : colors.quiet }]} />
                <Text style={[styles.chipText, { color: on ? colors.accent : colors.muted }]} numberOfLines={1}>{chip.label}</Text>
              </Pressable>
            );
          })}
      </ScrollView>
      {selectedAccount ? <Text style={[styles.subtle, { color: colors.muted }]}>{selectedAccount.platform} · {selectedAccount.connectionStatus}</Text> : null}

      {accountError || error ? <Text style={[styles.error, { color: colors.danger }]}>{accountError || error}</Text> : null}

      <View style={styles.tiles}>
        {[
          { label: 'Connected', value: String(connectedCount), sub: accountId === 'all' ? 'accounts' : 'this account' },
          { label: 'Open', value: String(visiblePositions.length), sub: `${buys} buy · ${visiblePositions.length - buys} sell` },
          { label: 'In profit', value: `${inProfit}`, sub: `of ${visiblePositions.length}`, tone: inProfit > 0 ? colors.accent : undefined },
        ].map((tile) => (
          <View key={tile.label} style={[styles.tile, { backgroundColor: colors.panel, borderColor: colors.line }]}>
            <Text style={[styles.tileLabel, { color: colors.quiet }]}>{tile.label.toUpperCase()}</Text>
            <Text style={[styles.tileValue, { color: tile.tone ?? colors.text }]}>{tile.value}</Text>
            <Text style={[styles.tileSub, { color: colors.muted }]} numberOfLines={1}>{tile.sub}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.section, { backgroundColor: colors.panel, borderColor: colors.line }]}>
        <View style={styles.sectionHead}>
          <View style={styles.inline}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{accountId === 'all' ? 'Open positions' : 'Account positions'}</Text>
            <View style={[styles.count, { backgroundColor: colors.accentDim }]}>
              <Text style={[styles.countText, { color: colors.accent }]}>{visiblePositions.length}</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Refresh dashboard" disabled={refreshing} onPress={refresh}
            style={[styles.refreshBtn, { borderColor: colors.line }]}
          >
            <Text style={[styles.refreshText, { color: colors.accent }]}>{refreshing ? 'Refreshing…' : '↻ Refresh'}</Text>
          </Pressable>
        </View>
        <PositionsList rows={visiblePositions} showAccount={accountId === 'all'} emptyLabel="No open positions for this view" />
      </View>
      <MyResults />
      <StrategyPerformance />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, borderWidth: 1 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveText: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  hero: { overflow: 'hidden', padding: 20, borderRadius: 20, borderWidth: 1, gap: 6 },
  glowA: { position: 'absolute', width: 260, height: 260, borderRadius: 130, top: -140, right: -90 },
  glowB: { position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -120, left: -70 },
  heroLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  heroValue: { fontSize: 38, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'], flexShrink: 1 },
  heroCurrency: { fontSize: 14, fontWeight: '700' },
  pctChip: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  pctText: { fontSize: 11, fontWeight: '700' },
  heroSplit: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 14, borderTopWidth: 1 },
  splitDivider: { width: 1, height: 30, marginHorizontal: 14 },
  splitLabel: { fontSize: 11, fontWeight: '600' },
  splitValue: { fontSize: 17, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  /** A ScrollView grows by default; this row must only be as tall as its chips. */
  chipsBar: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: 8, paddingVertical: 2, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: 240, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 99, borderWidth: 1 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, gap: 2 },
  tileLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  tileValue: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tileSub: { fontSize: 10 },
  section: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  count: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 11, fontWeight: '800' },
  refreshBtn: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  refreshText: { fontSize: 12, fontWeight: '700' },
  subtle: { fontSize: 11 },
  error: { fontSize: 12 },
  loader: { marginTop: 8 },
});
