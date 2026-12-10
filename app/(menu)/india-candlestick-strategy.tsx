import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';
import {
  buildIndiaCandlestickConfigUpsertBody,
  INDIA_INSTRUMENT_PRESETS,
} from '@/lib/india-candlestick-strategies';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

type TelegramGroupRow = { chatId: string; title: string };

type Config = {
  enabled?: boolean;
  instrumentKey?: string;
  symbol?: string;
  timeframe?: string;
  telegramChatId?: string;
  entryMode?: string;
  notificationsEnabled?: boolean;
};

export default function IndiaCandlestickStrategyDetail() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [name, setName] = useState('');
  const [config, setConfig] = useState<Config>({});
  const [signals, setSignals] = useState<Array<{ status: string; signalType: string; entryPrice: number }>>([]);
  const [telegramGroups, setTelegramGroups] = useState<TelegramGroupRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!token || !id) return;
    const [detail, sigs, groups] = await Promise.all([
      apiFetch<{ name: string; config: Config }>(`/india-candlestick-strategies/${id}`, { token }),
      apiFetch<Array<{ status: string; signalType: string; entryPrice: number }>>(
        `/india-candlestick-strategies/${id}/signals?limit=15`,
        { token },
      ),
      apiFetch<TelegramGroupRow[]>('/telegram-group-signals/groups', { token }).catch(() => []),
    ]);
    setName(detail.name);
    setConfig(detail.config ?? {});
    setSignals(sigs);
    setTelegramGroups(Array.isArray(groups) ? groups : []);
  }, [id, token]);

  useEffect(() => {
    void load().catch(() => setMessage('Load failed.'));
  }, [load]);

  async function save(patch: Partial<Config>) {
    if (!token || !id) return;
    setBusy(true);
    setMessage('');
    try {
      const body = buildIndiaCandlestickConfigUpsertBody(
        config as Record<string, unknown>,
        patch as Record<string, unknown>,
      );
      const saved = await apiFetch<Config>(`/india-candlestick-strategies/${id}/config`, {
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

  const instrumentPickerValue =
    INDIA_INSTRUMENT_PRESETS.find((p) => p.instrumentKey === config.instrumentKey)?.instrumentKey
    ?? INDIA_INSTRUMENT_PRESETS[0].instrumentKey;

  return (
    <>
      <Stack.Screen options={{ title: name || 'India strategy' }} />
      <Screen scroll>
        <Eyebrow>INDIA · NSE</Eyebrow>
        <Title>{name || id}</Title>
        <Hint>Alerts only — Upstox analytics token in API .env (UPSTOX_ANALYTICS_TOKEN). Separate from Forex candlestick.</Hint>

        <Card>
          <Text style={styles.label}>Instrument</Text>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={instrumentPickerValue}
              onValueChange={(v) => {
                const preset = INDIA_INSTRUMENT_PRESETS.find((p) => p.instrumentKey === v);
                if (preset) void save({ instrumentKey: preset.instrumentKey, symbol: preset.symbol });
              }}
              dropdownIconColor={colors.mint}
              style={{ color: colors.text }}
            >
              {INDIA_INSTRUMENT_PRESETS.map((p) => (
                <Picker.Item key={p.instrumentKey} label={p.label} value={p.instrumentKey} />
              ))}
            </Picker>
          </View>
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
          <Text style={styles.label}>Telegram group</Text>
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
            </Picker>
          </View>
          <Pressable
            style={styles.toggleRow}
            onPress={() => void save({ notificationsEnabled: config.notificationsEnabled === false })}
          >
            <Text style={styles.label}>Telegram alerts</Text>
            <Text style={styles.badge}>{config.notificationsEnabled !== false ? 'ON' : 'OFF'}</Text>
          </Pressable>
          <PrimaryButton
            label={config.enabled ? 'Disable scanner' : 'Enable scanner'}
            disabled={busy}
            onPress={() => void save({ enabled: !config.enabled })}
          />
          {message ? <Text style={styles.hint}>{message}</Text> : null}
        </Card>

        <Card>
          <Text style={styles.statLabel}>Recent signals</Text>
          {signals.length === 0 ? (
            <Hint>No signals yet.</Hint>
          ) : (
            signals.map((s, i) => (
              <Text key={i} style={styles.meta}>
                {s.signalType} · {s.status} · entry {s.entryPrice}
              </Text>
            ))
          )}
        </Card>
      </Screen>
    </>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    label: { color: colors.muted, fontSize: 12, marginTop: 10 },
    pickerWrap: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      marginTop: 4,
      overflow: 'hidden',
    },
    toggleRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: 12,
    },
    badge: { color: colors.mint, fontWeight: '700' },
    hint: { color: colors.muted, marginTop: 8 },
    statLabel: { color: colors.muted, fontSize: 11, textTransform: 'uppercase' },
    meta: { color: colors.text, fontSize: 13, marginTop: 6 },
  });
}