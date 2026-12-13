import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { buildCandlestickConfigUpsertBody } from '@/lib/candlestick-strategies';
import type { ThemeColors } from '@/constants/theme';
import { SymbolPicker } from '@/components/SymbolPicker';
import { useThemedStyles } from '@/hooks/useThemedStyles';

type TelegramGroupRow = { chatId: string; title: string; enabled?: boolean; isOwnGroup?: boolean };

type BrokerAccountRow = {
  id: string;
  platform?: string;
  connectionStatus?: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
};

type Config = {
  enabled?: boolean;
  symbol?: string;
  timeframe?: string;
  telegramChatId?: string;
  accountId?: string;
  entryMode?: string;
  mt5AutoTradeEnabled?: boolean;
  mt5Volume?: number;
};

export default function CandlestickStrategyDetail() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [config, setConfig] = useState<Config>({});
  const [signals, setSignals] = useState<Array<{ status: string; signalType: string; entryPrice: number }>>([]);
  const [telegramGroups, setTelegramGroups] = useState<TelegramGroupRow[]>([]);
  const [brokerAccounts, setBrokerAccounts] = useState<BrokerAccountRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!token || !id) return;
    const [detail, sigs, groups, accounts] = await Promise.all([
      apiFetch<{ name: string; config: Config }>(`/candlestick-strategies/${id}`, { token }),
      apiFetch<Array<{ status: string; signalType: string; entryPrice: number }>>(
        `/candlestick-strategies/${id}/signals?limit=15`,
        { token },
      ),
      apiFetch<TelegramGroupRow[]>('/telegram-group-signals/groups', { token }).catch(() => []),
      apiFetch<BrokerAccountRow[]>('/brokers/accounts', { token }).catch(() => []),
    ]);
    setName(detail.name);
    setConfig(detail.config ?? {});
    setSignals(sigs);
    setTelegramGroups(Array.isArray(groups) ? groups : []);
    setBrokerAccounts(Array.isArray(accounts) ? accounts : []);
  }, [id, token]);

  useEffect(() => {
    void load().catch(() => setMessage('Load failed.'));
  }, [load]);

  async function save(patch: Partial<Config>) {
    if (!token || !id) return;
    setBusy(true);
    setMessage('');
    try {
      const body = buildCandlestickConfigUpsertBody(
        config as Record<string, unknown>,
        patch as Record<string, unknown>,
      );
      const saved = await apiFetch<Config>(`/candlestick-strategies/${id}/config`, {
        method: 'PUT',
        token,
        body: JSON.stringify(body),
      });
      setConfig(saved);
      setMessage('Saved.');
      await load();
    } catch {
      setMessage('Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: name || 'Strategy' }} />
      <Screen scroll>
        <Eyebrow>CONFIG</Eyebrow>
        <Title>{name || id}</Title>
        <Hint>Pattern scanner — not MT5 auto-trade. Set account + Telegram for live alerts.</Hint>

        <Card>
          <Text style={styles.label}>Symbol</Text>
          <SymbolPicker
            inputStyle={styles.input}
            value={config.symbol ?? 'XAUUSD'}
            onChange={(v) => setConfig((c) => ({ ...c, symbol: v.toUpperCase() }))}
            onBlur={() => void save({ symbol: config.symbol })}
            onPick={(symbol) => void save({ symbol })}
          />
          <Text style={styles.label}>Timeframe</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={config.timeframe ?? '15M'}
              onValueChange={(v) => void save({ timeframe: String(v) })}
              dropdownIconColor={colors.mint}
              style={{ color: colors.text }}
            >
              {['1M', '5M', '15M', '30M', '1H', '4H', '1D'].map((tf) => (
                <Picker.Item key={tf} label={tf} value={tf} />
              ))}
            </Picker>
          </View>
          <Text style={styles.label}>Telegram group (alerts)</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={config.telegramChatId ?? ''}
              onValueChange={(v) => void save({ telegramChatId: String(v) })}
              dropdownIconColor={colors.mint}
              style={{ color: colors.text }}
            >
              <Picker.Item label="Select a group…" value="" />
              {telegramGroups.map((row) => (
                <Picker.Item key={row.chatId} label={row.title} value={row.chatId} />
              ))}
              {config.telegramChatId &&
              !telegramGroups.some((row) => row.chatId === config.telegramChatId) ? (
                <Picker.Item
                  label={`Saved (${config.telegramChatId})`}
                  value={config.telegramChatId}
                />
              ) : null}
            </Picker>
          </View>
          {telegramGroups.length === 0 ? (
            <Hint>Sync groups under Telegram signals menu first. Bot must be in the group.</Hint>
          ) : null}
          <Text style={styles.label}>Broker account (MT5 connected)</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={config.accountId ?? ''}
              onValueChange={(v) => void save({ accountId: String(v) })}
              dropdownIconColor={colors.mint}
              style={{ color: colors.text }}
            >
              <Picker.Item label="Select account…" value="" />
              {brokerAccounts
                .filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED')
                .map((row) => (
                  <Picker.Item key={row.id} label={brokerAccountLabel(row)} value={row.id} />
                ))}
              {config.accountId &&
              !brokerAccounts.some(
                (a) =>
                  a.id === config.accountId &&
                  a.platform === 'MT5' &&
                  a.connectionStatus === 'CONNECTED',
              ) ? (
                <Picker.Item
                  label={config.accountId}
                  value={config.accountId}
                />
              ) : null}
            </Picker>
          </View>
          {brokerAccounts.filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED').length === 0 ? (
            <Hint>Connect MT5 under Accounts menu first.</Hint>
          ) : null}
          <Pressable
            style={styles.toggleRow}
            onPress={() => void save({ mt5AutoTradeEnabled: !config.mt5AutoTradeEnabled })}
          >
            <Text style={styles.toggleLabel}>
              MT5 auto-trade: {config.mt5AutoTradeEnabled ? 'ON' : 'OFF'}
            </Text>
          </Pressable>
          <Text style={styles.label}>MT5 volume (lots)</Text>
          <TextInput
            style={styles.input}
            keyboardType="decimal-pad"
            editable={Boolean(config.mt5AutoTradeEnabled)}
            value={String(config.mt5Volume ?? 0.01)}
            onChangeText={(v) => setConfig((c) => ({ ...c, mt5Volume: Number(v) || 0.01 }))}
            onBlur={() => void save({ mt5Volume: config.mt5Volume ?? 0.01 })}
          />
          <PrimaryButton
            label={config.enabled ? 'Disable scanner' : 'Enable scanner'}
            onPress={() => void save({ enabled: !config.enabled })}
            loading={busy}
            disabled={busy}
          />
        </Card>

        {message ? <Text style={styles.msg}>{message}</Text> : null}

        <Card>
          <Text style={styles.section}>Recent signals</Text>
          {signals.length === 0 ? (
            <Hint>No signals yet.</Hint>
          ) : (
            signals.map((s, i) => (
              <Text key={`${s.entryPrice}-${i}`} style={styles.signalRow}>
                {s.signalType} · {s.status} · entry {s.entryPrice}
              </Text>
            ))
          )}
        </Card>
      </Screen>
    </>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    label: { color: theme.muted, fontSize: 12, marginBottom: 6, marginTop: 8 },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 8,
      color: theme.text,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    pickerWrap: { borderWidth: 1, borderColor: theme.line, borderRadius: 8, marginBottom: 4 },
    section: { color: theme.text, fontWeight: '600', marginBottom: 8 },
    signalRow: { color: theme.muted, fontSize: 12, marginBottom: 4 },
    msg: { color: theme.mint, marginVertical: 8 },
    toggleRow: {
      marginTop: 12,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.line,
    },
    toggleLabel: { color: theme.text, fontSize: 14, fontWeight: '600' },
  });
}