import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { TelegramOnly } from '@/components/TelegramOnly';
import { MarketSwitch } from '@/components/MarketSwitch';
import IndiaStrategiesScreen from '@/app/(menu)/india-strategies';
import { useMarket } from '@/lib/market-choice';
import { useAuth } from '@/context/AuthContext';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { apiFetch } from '@/lib/api';
import { useOwnerAccess } from '@/lib/owner-access';
import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import type { ThemeColors } from '@/constants/theme';
import { useFusionLots } from '@/hooks/useFusionLots';
import { useThemedStyles } from '@/hooks/useThemedStyles';


type Tab = 'auto' | 'telegram';

type AutoTradeSession = {
  accountId: string;
  enabled: boolean;
  telegramAlertsEnabled?: boolean;
  strategyId: string;
  symbol: string;
  volume?: number;
};

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus?: string;
};

/** Forex strategies or India strategy alerts, by the Forex | India switch. */
export default function StrategiesTab() {
  const market = useMarket();
  return market === 'india' ? <IndiaStrategiesScreen header={<MarketSwitch alerts />} /> : <StrategiesScreen />;
}

function StrategiesScreen() {
  const styles = useThemedStyles(createStyles);

  const { token } = useAuth();
  const fusionLots = useFusionLots(token);
  const [tab, setTab] = useState<Tab>('auto');
  const { telegram } = useOwnerAccess();
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [sessions, setSessions] = useState<AutoTradeSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [acc, rows] = await Promise.all([
        apiFetch<BrokerAccount[]>('/brokers/accounts', { token }),
        apiFetch<AutoTradeSession[]>('/auto-trade', { token }),
      ]);
      setAccounts(acc);
      setSessions(rows);
    } catch {
      setMessage('Could not load strategy sessions.');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleAutoTrade(accountId: string, enable: boolean) {
    const row = sessions.find((s) => s.accountId === accountId);
    const strategyId = row?.strategyId ?? 'GOLD_SCALP';
    const symbol = row?.symbol ?? 'XAUUSD';
    const volume = row?.volume ?? 0.01;
    setBusy(true);
    setMessage('');
    try {
      await apiFetch('/auto-trade', {
        method: 'POST',
        token,
        body: JSON.stringify({
          accountId,
          enabled: enable,
          telegramAlertsEnabled: row?.telegramAlertsEnabled ?? false,
          strategyId,
          symbol,
          volume,
        }),
      });
      setMessage(enable ? 'MT5 auto trade started for this account.' : 'MT5 auto trade stopped.');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  async function toggleTelegram(accountId: string, enable: boolean) {
    const row = sessions.find((s) => s.accountId === accountId);
    const strategyId = row?.strategyId ?? 'GOLD_SCALP';
    const symbol = row?.symbol ?? 'XAUUSD';
    const volume = row?.volume ?? 0.01;
    setBusy(true);
    setMessage('');
    try {
      await apiFetch('/auto-trade', {
        method: 'POST',
        token,
        body: JSON.stringify({
          accountId,
          enabled: row?.enabled ?? false,
          telegramAlertsEnabled: enable,
          strategyId,
          symbol,
          volume,
        }),
      });
      setMessage(enable ? 'Telegram alerts started.' : 'Telegram alerts stopped.');
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll>
      <MarketSwitch />
      <Eyebrow>STRATEGY</Eyebrow>
      <Title>Strategy control</Title>
      <Hint>Each broker account keeps its own strategy. Use Auto tab to run MT5{telegram ? '; Telegram tab to start or stop alerts only' : ''}.</Hint>

      <Pressable onPress={() => router.push('/(menu)/forex-strategies')}>
        <Card>
          <Text style={styles.acc}>Forex Strategies</Text>
          <Text style={styles.meta}>Every forex and gold strategy — candlestick alerts, MT5 and backtest</Text>
        </Card>
      </Pressable>

      <Pressable onPress={() => router.push('/(menu)/india-strategies')}>
        <Card>
          <Text style={styles.acc}>India Index Strategies</Text>
          <Text style={styles.meta}>All NIFTY, BANKNIFTY and SENSEX strategies — alerts for setup, entry, TP1 and exit</Text>
        </Card>
      </Pressable>

      <View style={styles.tabs}>
        <Pressable style={[styles.tab, tab === 'auto' && styles.tabActive]} onPress={() => setTab('auto')}>
          <Text style={styles.tabText}>Auto trade</Text>
        </Pressable>
        <TelegramOnly>
          <Pressable style={[styles.tab, tab === 'telegram' && styles.tabActive]} onPress={() => setTab('telegram')}>
            <Text style={styles.tabText}>Telegram alerts</Text>
          </Pressable>
        </TelegramOnly>
      </View>

      {message ? <Text style={styles.msg}>{message}</Text> : null}

      {accounts.filter((a) => a.connectionStatus === 'CONNECTED').length === 0 ? (
        <Card>
          <Hint>Connect MT5 accounts first. Configure in Auto trade tab.</Hint>
        </Card>
      ) : (
        accounts
          .filter((a) => a.connectionStatus === 'CONNECTED')
          .map((acc) => {
          const row = sessions.find((s) => s.accountId === acc.id);
          const label = brokerAccountLabel(acc);
          const mt5On = Boolean(row?.enabled);
          const tgOn = Boolean(row?.telegramAlertsEnabled);
          return (
            <Card key={acc.id}>
              <Text style={styles.acc}>{label}</Text>
              <Text style={styles.meta}>
                {row ? `${mt5On || tgOn ? '' : 'Stopped · last setup: '}${row.strategyId.replaceAll('_', ' ')} · ${row.symbol}` : 'No setup yet — use Auto trade tab'}
              </Text>
              {fusionLots[acc.id] ? (
                <Text style={[styles.badge, styles.badgeOn]}>Fusion AI Agent auto trade on · {fusionLots[acc.id]} lot</Text>
              ) : null}
              {tab === 'auto' || !telegram ? (
                <View style={styles.actions}>
                  <Text style={[styles.badge, mt5On ? styles.badgeOn : styles.badgeOff]}>
                    MT5: {mt5On ? 'ON' : 'OFF'}
                  </Text>
                  {mt5On ? (
                    <PrimaryButton
                      label="Stop MT5"
                      variant="danger"
                      disabled={busy}
                      onPress={() => void toggleAutoTrade(acc.id, false)}
                    />
                  ) : (
                    <PrimaryButton
                      label="Start MT5"
                      disabled={busy}
                      onPress={() => void toggleAutoTrade(acc.id, true)}
                    />
                  )}
                </View>
              ) : (
                <View style={styles.actions}>
                  <Text style={[styles.badge, tgOn ? styles.badgeOn : styles.badgeOff]}>
                    Telegram: {tgOn ? 'ON' : 'OFF'}
                  </Text>
                  {tgOn ? (
                    <PrimaryButton
                      label="Stop alerts"
                      variant="danger"
                      disabled={busy}
                      onPress={() => void toggleTelegram(acc.id, false)}
                    />
                  ) : (
                    <PrimaryButton
                      label="Start alerts"
                      disabled={busy}
                      onPress={() => void toggleTelegram(acc.id, true)}
                    />
                  )}
                </View>
              )}
            </Card>
          );
        })
      )}

      <PrimaryButton label="Refresh" variant="ghost" onPress={() => void load()} loading={busy} />
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8 },
  tab: {
    flex: 1,
    ...buttonLayout.tab,
    borderWidth: 1,
    borderColor: theme.line,
  },
  tabActive: { borderColor: theme.mint, backgroundColor: theme.mintDim },
  tabText: buttonLabelText('tab', theme.text),
  acc: { color: theme.text, fontSize: 15, fontWeight: '600' },
  meta: { color: theme.muted, fontSize: 12 },
  badge: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  badgeOn: { color: theme.mint },
  badgeOff: { color: theme.quiet },
  actions: { gap: 8, marginTop: 8 },
  msg: { color: theme.mint, fontSize: 12 },
  });
}
