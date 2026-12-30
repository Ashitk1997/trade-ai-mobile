import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { FusionProtectionCard } from '@/components/FusionProtectionCard';
import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { apiFetch } from '@/lib/api';

type Tab = 'journal' | 'alerts' | 'news' | 'protection';

type FusionAlert = {
  _id?: string;
  symbol?: string;
  timeframe?: string;
  decision?: string;
  finalScore?: number;
  pulseSummary?: string;
  signalStrategy?: string;
  learnedStrategy?: string;
  entry?: number;
  sl?: number;
  tp1?: number;
};

type FusionJournalEntry = {
  _id: string;
  callAt: string;
  symbol: string;
  side: string;
  entry: number;
  sl: number;
  hasStudy?: boolean;
};

type FusionStudy = {
  analysis?: { reasonMr?: string; reasonEn?: string; featuresSummary?: { strategy_name?: string } };
  meta?: { message_mr?: string };
};

type FusionNewsItem = {
  _id?: string;
  title: string;
  impact?: string;
  impactScore?: number;
  impactNoteEn?: string;
  isNew?: boolean;
};

type FusionStatus = {
  hint_mr?: string;
  checks?: { candles_in_db?: number; alerts_saved?: number };
};

function strategyDisplayName(alert: FusionAlert): string | undefined {
  const name = alert.signalStrategy?.trim() || alert.learnedStrategy?.trim();
  if (!name) return undefined;
  if (name === 'FUSION_BULLISH') return 'Fusion Bullish (T+N+S)';
  if (name === 'FUSION_BEARISH') return 'Fusion Bearish (T+N+S)';
  return name.replace(/_/g, ' ');
}

export default function FusionAgentScreen() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const [tab, setTab] = useState<Tab>('journal');
  const [alerts, setAlerts] = useState<FusionAlert[]>([]);
  const [journal, setJournal] = useState<FusionJournalEntry[]>([]);
  const [news, setNews] = useState<FusionNewsItem[]>([]);
  const [study, setStudy] = useState<FusionStudy | null>(null);
  const [status, setStatus] = useState<FusionStatus | null>(null);
  const [csv, setCsv] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    // Each part shows on its own: a slow or failed one does not hold back the others.
    const parts = await Promise.allSettled([
      apiFetch<FusionStatus>('/fusion-agent/status', { token, skipLoader: true }).then(setStatus),
      apiFetch<FusionAlert[]>('/fusion-agent/alerts', { token, skipLoader: true }).then(setAlerts),
      apiFetch<FusionJournalEntry[]>('/fusion-agent/journal', { token, skipLoader: true }).then(setJournal),
      apiFetch<FusionNewsItem[]>('/fusion-agent/news', { token, skipLoader: true }).then(setNews),
    ]);
    const failed = parts.find((part) => part.status === 'rejected');
    if (failed) throw failed.reason;
  }, [token]);

  useEffect(() => {
    void load()
      .catch((e) => setMsg(e instanceof Error ? e.message : 'Load failed'))
      .finally(() => setLoading(false));
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
      setMsg('');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
  };

  const runScan = async () => {
    if (!token) return;
    try {
      const r = await apiFetch<{ created: number; marketPulse: string }>('/fusion-agent/alerts/run', {
        method: 'POST',
        token,
      });
      setMsg(`Scan: ${r.created} new`);
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Scan failed');
    }
  };

  const importCsv = async () => {
    if (!token || !csv.trim()) return;
    try {
      const r = await apiFetch<{ imported: number }>('/fusion-agent/journal/import/csv', {
        method: 'POST',
        token,
        body: JSON.stringify({ csv }),
      });
      setMsg(`Imported ${r.imported}`);
      setCsv('');
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Import failed');
    }
  };

  const runStudy = async (id: string) => {
    if (!token) return;
    try {
      const r = await apiFetch<FusionStudy>(`/fusion-agent/journal/${id}/analyze`, { method: 'POST', token });
      setStudy(r);
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Study failed');
    }
  };

  const pollNews = async () => {
    if (!token) return;
    try {
      await apiFetch('/fusion-agent/news/poll', { method: 'POST', token });
      await load();
      setMsg('News updated');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Poll failed');
    }
  };

  if (loading) {
    return (
      <Screen>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.accent} />}
      >
        <Eyebrow>FUSION AI</Eyebrow>
        <Title>Fusion AI Agent</Title>
        <Hint>Journal · Alerts · News · SL and profit protection</Hint>
        {status?.hint_mr ? <Text style={[styles.hint, { color: colors.muted }]}>{status.hint_mr}</Text> : null}
        {msg ? <Text style={[styles.msg, { color: colors.accent }]}>{msg}</Text> : null}

        <View style={styles.tabs}>
          {(['journal', 'alerts', 'news', 'protection'] as Tab[]).map((t) => (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tab, tab === t && { borderColor: colors.accent }]}
            >
              <Text style={{ color: tab === t ? colors.accent : colors.muted, fontWeight: '600' }}>
                {t === 'journal' ? 'Journal' : t === 'alerts' ? 'Alerts' : t === 'news' ? 'News' : 'Protect'}
              </Text>
            </Pressable>
          ))}
        </View>

        {tab === 'alerts' && (
          <>
            <PrimaryButton label="Scan now" onPress={() => void runScan()} />
            {alerts.length === 0 ? (
              <Card>
                <Text style={{ color: colors.muted }}>No fusion alerts yet.</Text>
              </Card>
            ) : (
              alerts.map((a) => (
                <Card key={String(a._id)}>
                  <Text style={[styles.alertTitle, { color: colors.text }]}>
                    {a.symbol} {a.timeframe} · {a.decision}
                  </Text>
                  {strategyDisplayName(a) ? (
                    <Text style={{ color: colors.accent, marginTop: 6 }}>
                      Strategy: {strategyDisplayName(a)}
                    </Text>
                  ) : null}
                  <Text style={{ color: colors.muted, marginTop: 6 }}>{a.pulseSummary}</Text>
                </Card>
              ))
            )}
          </>
        )}

        {tab === 'journal' && (
          <>
            <Card>
              <Text style={[styles.label, { color: colors.muted }]}>CSV import</Text>
              <TextInput
                multiline
                value={csv}
                onChangeText={setCsv}
                placeholder="callAt, symbol, side, entry, sl…"
                style={[styles.csv, { borderColor: colors.line, color: colors.text }]}
                placeholderTextColor={colors.quiet}
              />
              <PrimaryButton label="Import CSV" onPress={() => void importCsv()} />
            </Card>
            {study?.analysis && (
              <Card>
                <Text style={[styles.alertTitle, { color: colors.text }]}>Study</Text>
                <Text style={{ color: colors.text, marginTop: 8 }}>
                  {study.analysis.reasonMr || study.analysis.reasonEn}
                </Text>
                <Pressable onPress={() => setStudy(null)}>
                  <Text style={{ color: colors.accent, marginTop: 8 }}>Close</Text>
                </Pressable>
              </Card>
            )}
            {journal.map((j) => (
              <Card key={j._id}>
                <Text style={[styles.alertTitle, { color: colors.text }]}>
                  {j.symbol} {j.side} {j.hasStudy ? '· Study ✓' : ''}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{new Date(j.callAt).toLocaleString()}</Text>
                <Text style={{ color: colors.quiet, marginTop: 4 }}>
                  E {j.entry} SL {j.sl}
                </Text>
                <Pressable onPress={() => void runStudy(j._id)} style={styles.studyBtn}>
                  <Text style={{ color: colors.accent, fontWeight: '600' }}>Study</Text>
                </Pressable>
              </Card>
            ))}
          </>
        )}

        {tab === 'protection' && <FusionProtectionCard />}

        {tab === 'news' && (
          <>
            <PrimaryButton label="Poll news" onPress={() => void pollNews()} />
            {news.map((item) => (
              <Card key={item._id || item.title}>
                {item.isNew ? <Text style={{ color: colors.accent, fontSize: 11 }}>NEW</Text> : null}
                <Text style={[styles.alertTitle, { color: colors.text }]}>{item.title}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  {item.impact} · {item.impactScore}/100
                </Text>
                {item.impactNoteEn ? <Text style={{ color: colors.quiet, marginTop: 6 }}>{item.impactNoteEn}</Text> : null}
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { marginTop: 8, fontSize: 13, lineHeight: 18 },
  msg: { marginVertical: 8, fontSize: 13 },
  tabs: { flexDirection: 'row', gap: 8, marginVertical: 12 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: '#333', alignItems: 'center' },
  label: { fontSize: 12, marginBottom: 6 },
  csv: { borderWidth: 1, borderRadius: 8, padding: 8, minHeight: 72, marginBottom: 10, textAlignVertical: 'top' },
  alertTitle: { fontWeight: '700', fontSize: 15 },
  studyBtn: { marginTop: 10 },
});