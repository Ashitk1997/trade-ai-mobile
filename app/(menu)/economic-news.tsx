import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';

type RiskStatus = {
  status: string;
  reason: string;
  blockingEvent?: string;
};

type CalendarRow = {
  eventId: string;
  event: string;
  timeLocal: string;
  dateLocal: string;
  importance: string;
  actual: string | null;
};

export default function EconomicNewsScreen() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const [risk, setRisk] = useState<RiskStatus | null>(null);
  const [items, setItems] = useState<CalendarRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [riskRes, calRes] = await Promise.all([
        apiFetch<RiskStatus>('/news/risk/status', { token, skipLoader: true }),
        apiFetch<{ items: CalendarRow[] }>('/news/calendar/today', { token, skipLoader: true }),
      ]);
      setRisk(riskRes);
      setItems(calRes.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load news');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const statusColor =
    risk?.status === 'TRADING_BLOCKED'
      ? colors.danger
      : risk?.status === 'NEWS_WARNING'
        ? colors.accent
        : colors.text;

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load()}>
      <View>
        <Eyebrow>MACRO CALENDAR</Eyebrow>
        <Title>Economic news</Title>
        <Hint>USD releases, news windows, and auto-trade protection for XAUUSD.</Hint>
      </View>

      {loading && !risk ? (
        <ActivityIndicator color={colors.accent} />
      ) : null}

      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      <Card>
        <Text style={[styles.statusLabel, { color: statusColor }]}>{risk?.status ?? '—'}</Text>
        <Text style={{ color: colors.muted }}>{risk?.reason ?? 'Loading risk status…'}</Text>
        {risk?.blockingEvent ? <Text style={{ color: colors.text, marginTop: 6 }}>{risk.blockingEvent}</Text> : null}
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Today (IST)</Text>
        {items.length === 0 ? (
          <Text style={{ color: colors.muted }}>No events — check API NEWS_API_KEY and sync.</Text>
        ) : (
          items.slice(0, 12).map((row) => (
            <View key={row.eventId} style={[styles.row, { borderBottomColor: colors.line }]}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{row.event}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {row.dateLocal} {row.timeLocal} · {row.importance} · Actual: {row.actual ?? '—'}
              </Text>
            </View>
          ))
        )}
      </Card>

      <PrimaryButton label="Refresh" onPress={() => void load()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusLabel: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  sectionTitle: { fontWeight: '700', marginBottom: 10 },
  row: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});