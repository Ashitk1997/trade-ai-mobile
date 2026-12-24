import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { alpha, Badge, EmptyBox, HeroCard, Kicker, SectionTitle } from '@/components/IndiaUi';
import { ChatPicker, type TelegramChat } from '@/components/TelegramChatPicker';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import {
  ALERT_UNTIL_CHOICES, alertUntilLabel, decisionLabel, EXIT_LABEL, FUSION_INDICES, fusionDayTime, fusionFetch, fusionTime, type FusionDecision, type FusionOverview,
  type FusionSetting, type FusionSnapshot, type FusionTrade, type FusionTradeStats,
} from '@/lib/india-fusion';

const REFRESH_MS = 30_000;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const rs = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`);
const signed = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}`);
const tone = (decision: FusionDecision) => (decision === 'BUY_CE' ? 'good' : decision === 'BUY_PE' ? 'bad' : 'neutral');

/** India Fusion AI: NIFTY, BANKNIFTY and SENSEX scored from candles, the option chain and news. Staff only for now. */
export default function IndiaFusionScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token, user } = useAuth();
  const staff = user?.role === 'admin' || user?.role === 'super_admin';
  const [data, setData] = useState<FusionOverview | null>(null);
  const [draft, setDraft] = useState<FusionSetting | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'refresh'>('');
  const [refreshing, setRefreshing] = useState(false);
  const [groups, setGroups] = useState<TelegramChat[] | null>(null);

  // The user's Telegram groups, synced under Telegram auto trade. Without a connected Telegram the list is empty.
  useEffect(() => {
    if (!token || !staff) return;
    apiFetch<TelegramChat[]>('/telegram-group-signals/groups', { token, skipLoader: true })
      .then((rows) => setGroups(Array.isArray(rows) ? rows.map(({ chatId, title }) => ({ chatId: String(chatId), title })) : []))
      .catch(() => setGroups([]));
  }, [token, staff]);

  const load = useCallback(async () => {
    if (!token || !staff) return;
    try {
      const next = await fusionFetch<FusionOverview>('', token);
      setData(next);
      setDraft((old) => old ?? next.setting);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India Fusion AI.');
    }
  }, [token, staff]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const poll = async () => {
        await load();
        if (active) timer = setTimeout(() => void poll(), REFRESH_MS);
      };
      void poll();
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }, [load]),
  );

  async function save(change: Partial<FusionSetting>) {
    if (!draft || !token) return;
    const next = { ...draft, ...change };
    setDraft(next);
    setBusy('save');
    setActionError('');
    setNotice('');
    try {
      const saved = await fusionFetch<FusionSetting>('settings', token, 'PUT', {
        enabled: next.enabled, underlyings: next.underlyings, telegramChatId: next.telegramChatId, aiExplain: next.aiExplain,
        alertUntil: next.alertUntil,
      });
      setDraft(saved);
      setNotice('Saved.');
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not save.');
    } finally {
      setBusy('');
    }
  }

  async function scoreNow() {
    if (!token) return;
    setBusy('refresh');
    setActionError('');
    setNotice('');
    try {
      setData(await fusionFetch<FusionOverview>('refresh', token, 'POST'));
      setNotice('Scored all indices now. A refresh is never sent to Telegram.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not score the indices.');
    } finally {
      setBusy('');
    }
  }

  if (!staff) {
    return <Screen><EmptyBox>India Fusion AI is not open yet.</EmptyBox></Screen>;
  }
  if (!data || !draft) {
    return (
      <Screen>
        {loadError ? <Text style={styles.error}>{loadError}</Text> : <ActivityIndicator color={colors.accent} />}
      </Screen>
    );
  }

  const today = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
  const sentToday = data.alerts.filter((row) => row.tradingDay === today).length;
  const byIndex = new Map(data.latest.map((row) => [row.underlying, row]));

  return (
    <Screen
      scroll
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void load().finally(() => setRefreshing(false));
      }}
    >
      <HeroCard>
        <Kicker live={data.marketOpen}>{data.marketOpen ? 'MARKET OPEN · SCANS EVERY 5 MIN' : 'MARKET CLOSED'}</Kicker>
        <Text style={styles.heroTitle}>India Fusion AI</Text>
        <Text style={styles.heroSub}>Candles, option chain and news in one BUY CE / BUY PE / WAIT call. Alerts only, no orders.</Text>
        <View style={styles.pills}>
          <Badge label={data.dataAvailable ? 'Market data on' : 'Market data off'} tone={data.dataAvailable ? 'good' : 'bad'} />
          <Badge label={data.aiAvailable ? 'AI explanation on' : 'AI explanation off'} tone={data.aiAvailable ? 'good' : 'neutral'} />
          <Badge label={`Sent today ${sentToday}`} />
          <Badge label="Staff · test" tone="warn" />
        </View>
      </HeroCard>

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
      {notice ? <Hint>{notice}</Hint> : null}

      <Card>
        <SectionTitle title="Telegram alerts" />
        <View style={styles.switchRow}>
          <Text style={styles.label}>Send alerts</Text>
          <Switch value={draft.enabled} disabled={busy !== ''} onValueChange={(value) => void save({ enabled: value })}
            trackColor={{ true: colors.accent, false: colors.line }} />
        </View>
        <View style={styles.chips}>
          {FUSION_INDICES.map((index) => {
            const on = draft.underlyings.includes(index);
            return (
              <Pressable
                key={index} disabled={busy !== ''} style={[styles.chip, on && styles.chipOn]}
                onPress={() => void save({ underlyings: on ? draft.underlyings.filter((row) => row !== index) : [...draft.underlyings, index] })}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{index}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.label, { marginTop: 6 }]}>Alerts until</Text>
        <View style={styles.chips}>
          {ALERT_UNTIL_CHOICES.map((choice) => {
            const on = draft.alertUntil === choice.value;
            return (
              <Pressable
                key={choice.value} disabled={busy !== ''} style={[styles.chip, on && styles.chipOn]}
                onPress={() => void save({ alertUntil: choice.value })}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{choice.label}</Text>
                <Text style={[styles.chipHint, on && styles.chipTextOn]}>{choice.hint}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.label}>AI explanation</Text>
          <Switch value={draft.aiExplain} disabled={busy !== '' || !data.aiAvailable} onValueChange={(value) => void save({ aiExplain: value })}
            trackColor={{ true: colors.accent, false: colors.line }} />
        </View>
        <Text style={[styles.label, { marginTop: 6 }]}>Telegram group</Text>
        <ChatPicker
          value={draft.telegramChatId} onChange={(chat) => setDraft({ ...draft, telegramChatId: chat })} groups={groups ?? []}
          emptyLabel="India alerts group (default)" label="Telegram group for India Fusion alerts"
        />
        {groups && groups.length === 0 ? (
          <Hint>No groups found. Connect Telegram and tap Sync groups under Telegram auto trade, or pick “Enter a chat ID…”.</Hint>
        ) : null}
        <View style={styles.buttons}>
          <PrimaryButton label="Save" fill loading={busy === 'save'} disabled={busy !== ''} onPress={() => void save({})} />
          <PrimaryButton label="Score now" variant="ghost" fill loading={busy === 'refresh'} disabled={busy !== ''} onPress={() => void scoreNow()} />
        </View>
        {draft.lastError ? <Text style={styles.error}>{draft.lastError}</Text> : null}
        <Hint>{`A new BUY CE / BUY PE is sent from 9:30 AM to ${alertUntilLabel(draft.alertUntil)}, at most every 15 minutes per index.`}</Hint>
      </Card>

      {FUSION_INDICES.map((index) => (
        <IndexCard key={index} index={index} row={byIndex.get(index)} timeline={data.timeline[index] ?? []} />
      ))}

      <PaperTrades paper={data.paper} />

      <Card>
        <SectionTitle title="Alerts sent" count={data.alerts.length} />
        {data.alerts.length === 0 ? <EmptyBox>No alert yet.</EmptyBox> : data.alerts.map((row) => (
          <View key={row.id} style={styles.alertRow}>
            <View style={styles.alertTop}>
              <Text style={styles.alertIndex}>{row.underlying}</Text>
              <Badge label={decisionLabel(row.decision)} tone={tone(row.decision)} />
              <Text style={styles.alertTime}>{fusionDayTime(row.at)}</Text>
            </View>
            <Text style={styles.alertLine}>
              Score {signed(row.score)} · Spot {num(row.spot)}
              {row.plan?.strike ? ` · ${row.plan.strike} ${row.plan.optionType} ${rs(row.plan.premiumEntry)}` : ''}
            </Text>
            {row.plan ? <Text style={styles.alertLine}>SL {num(row.plan.stop)} · TP1 {num(row.plan.target1)} · TP2 {num(row.plan.target2)}</Text> : null}
          </View>
        ))}
      </Card>
      <Hint>Technical 60% · option chain 25% · news 15%. Premiums are estimates. Alerts only — not investment advice.</Hint>
    </Screen>
  );
}

function IndexCard({ index, row, timeline }: {
  index: string; row?: FusionSnapshot; timeline: Array<{ at: number; score: number }>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [showNews, setShowNews] = useState(false);
  if (!row) {
    return <Card><SectionTitle title={index} /><EmptyBox>No scan yet. Tap Score now.</EmptyBox></Card>;
  }
  const accent = row.decision === 'BUY_CE' ? colors.accent : row.decision === 'BUY_PE' ? colors.danger : colors.line;
  const plan = row.plan;
  const reasons = [...(row.reasons?.technical ?? []), ...(row.reasons?.options ?? []), ...(row.reasons?.news ?? [])];
  return (
    <Card>
      <View style={[styles.accentBar, { backgroundColor: accent }]} />
      <View style={styles.cardHead}>
        <View>
          <Text style={styles.index}>{index}</Text>
          <Text style={styles.muted}>Spot {num(row.spot)} · {fusionTime(row.at)}{row.source === 'MANUAL' ? ' · manual' : ''}</Text>
        </View>
        <View style={styles.callBox}>
          <View style={[styles.callBadge, { backgroundColor: row.decision === 'WAIT' ? alpha(colors.muted, 0.15) : accent }]}>
            <Text style={[styles.callText, { color: row.decision === 'WAIT' ? colors.muted : colors.bg }]}>{decisionLabel(row.decision)}</Text>
          </View>
          <Text style={styles.muted}>confidence {row.confidence}%</Text>
        </View>
      </View>

      <View style={styles.gauge}>
        <View style={[styles.gaugeBand, { left: 0, backgroundColor: alpha(colors.danger, 0.3) }]} />
        <View style={[styles.gaugeBand, { right: 0, backgroundColor: alpha(colors.accent, 0.3) }]} />
        <View style={[styles.gaugeMark, { left: `${(row.score + 100) / 2}%`, backgroundColor: colors.text }]} />
      </View>
      <View style={styles.gaugeLabels}>
        <Text style={styles.muted}>−100 PE</Text>
        <Text style={styles.score}>{signed(row.score)}</Text>
        <Text style={styles.muted}>CE +100</Text>
      </View>

      <Part label="Technical" value={row.technical} />
      <Part label="Options" value={row.options} />
      <Part label="News" value={row.news} />

      {timeline.length > 1 ? (
        <View style={styles.bars}>
          {timeline.slice(-48).map((point) => (
            <View key={point.at} style={styles.barCell}>
              <View style={[styles.bar, {
                height: `${Math.max(2, Math.abs(point.score) / 2)}%`,
                backgroundColor: point.score >= 0 ? colors.accent : colors.danger,
                ...(point.score >= 0 ? { bottom: '50%' } : { top: '50%' }),
              }]} />
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.facts}>
        <Fact label="PCR" value={row.pcr === undefined ? '—' : String(row.pcr)} />
        <Fact label="Support" value={num(row.support)} />
        <Fact label="Resist." value={num(row.resistance)} />
        <Fact label={row.expiryDay ? 'Expiry · today' : 'Expiry'} value={row.expiry?.slice(5) ?? '—'} />
      </View>

      {plan ? (
        <View style={styles.plan}>
          <View style={styles.planHead}>
            <Text style={styles.planTitle}>{plan.strike ? `${index} ${plan.strike} ${plan.optionType}` : 'Index levels'}</Text>
            {plan.premiumEntry ? <Text style={styles.planPremium}>@ {rs(plan.premiumEntry)}</Text> : null}
          </View>
          <View style={styles.planGrid}>
            <Level label="SL" index={plan.stop} premium={plan.premiumEntry ? plan.premiumStop : undefined} color={colors.danger} />
            <Level label="TP1" index={plan.target1} premium={plan.premiumEntry ? plan.premiumTarget1 : undefined} color={colors.text} />
            <Level label="TP2" index={plan.target2} premium={plan.premiumEntry ? plan.premiumTarget2 : undefined} color={colors.accent} />
          </View>
        </View>
      ) : null}

      {reasons.map((reason) => <Text key={reason} style={styles.reason}>• {reason}</Text>)}
      {(row.reasons?.notes ?? []).map((note) => <Text key={note} style={styles.note}>⚠️ {note}</Text>)}
      {row.explanation ? <Text style={styles.ai}>🧠 {row.explanation}</Text> : null}
      {row.headlines?.length ? (
        <>
          <Pressable onPress={() => setShowNews(!showNews)}>
            <Text style={styles.newsToggle}>{showNews ? '▾' : '▸'} {row.headlines.length} headlines</Text>
          </Pressable>
          {showNews ? row.headlines.map((item) => (
            <Pressable key={item.title} disabled={!item.url} onPress={() => item.url && void Linking.openURL(item.url)}>
              <Text style={[styles.headline, { color: item.tone > 0 ? colors.accent : item.tone < 0 ? colors.danger : colors.muted }]}>
                {item.title} <Text style={styles.muted}>· {item.source}</Text>
              </Text>
            </Pressable>
          )) : null}
        </>
      ) : null}
    </Card>
  );
}

const money = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`);
const pts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value * 10) / 10)} pts`);
const highOf = (trade: FusionTrade) => Math.max(trade.premiumHigh ?? 0, trade.premiumExit ?? 0, trade.lastPrice ?? 0);

/** Phase 2: every alert paper-traded on its ATM option (1 lot), with totals. */
function PaperTrades({ paper }: { paper: FusionOverview['paper'] }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Card>
      <SectionTitle title="Paper trades" count={paper.open.length} />
      <View style={styles.statRow}>
        <StatBox label="Today" stats={paper.stats.today} />
        <StatBox label="30 days" stats={paper.stats.month} />
        <StatBox label="All" stats={paper.stats.all} />
      </View>
      {paper.open.map((trade) => <TradeRow key={trade.id} trade={trade} />)}
      {paper.recent.length === 0 && paper.open.length === 0 ? <EmptyBox>No paper trade yet. Each new alert opens one.</EmptyBox> : null}
      {paper.recent.map((trade) => <TradeRow key={trade.id} trade={trade} />)}
      <Hint>ATM option at the real price · 1 lot · P&L net of estimated charges. No orders.</Hint>
    </Card>
  );
}

function StatBox({ label, stats }: { label: string; stats: FusionTradeStats }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <View style={styles.statBox}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.statValue, { color: stats.netPnl > 0 ? colors.accent : stats.netPnl < 0 ? colors.danger : colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {money(stats.netPnl)}
      </Text>
      <Text style={styles.statSub}>{stats.trades} · {stats.winRate}% won</Text>
    </View>
  );
}

function TradeRow({ trade }: { trade: FusionTrade }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const open = trade.status === 'OPEN';
  const result = open ? trade.livePnl : trade.netPnl;
  const points = open ? trade.livePoints : trade.points;
  const color = (result ?? 0) > 0 ? colors.accent : (result ?? 0) < 0 ? colors.danger : colors.muted;
  return (
    <View style={styles.alertRow}>
      <View style={styles.alertTop}>
        <Text style={styles.alertIndex}>{trade.underlying} {trade.strike} {trade.optionType}</Text>
        <Badge label={open ? (trade.target1Done ? 'Open · TP1 ✓' : 'Open') : (EXIT_LABEL[trade.exitReason ?? ''] ?? '—')} tone={open ? 'warn' : (result ?? 0) > 0 ? 'good' : (result ?? 0) < 0 ? 'bad' : 'neutral'} />
        <Text style={[styles.tradePnl, { color }]}>{money(result)}</Text>
      </View>
      <Text style={styles.alertLine}>
        {open ? fusionTime(trade.entryAt) : fusionDayTime(trade.entryAt)} · {rs(trade.premiumEntry)} → {rs(open ? trade.lastPrice : trade.premiumExit)} · <Text style={{ color }}>{pts(points)}</Text>
      </Text>
      <Text style={styles.alertLine}>
        🚀 High <Text style={styles.highText}>{rs(highOf(trade))}</Text>
        {open ? ` · SL ${num(trade.spotStop)} · TP2 ${num(trade.spotTarget2)}` : ''}
      </Text>
    </View>
  );
}

function Part({ label, value }: { label: string; value?: number }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const width = value === undefined ? 0 : Math.abs(value) / 2;
  return (
    <View style={styles.part}>
      <Text style={styles.partLabel}>{label}</Text>
      <View style={styles.partTrack}>
        <View style={[styles.partFill, {
          width: `${width}%`, backgroundColor: (value ?? 0) < 0 ? colors.danger : colors.accent,
          ...((value ?? 0) < 0 ? { right: '50%' } : { left: '50%' }),
        }]} />
        <View style={styles.partMid} />
      </View>
      <Text style={styles.partValue}>{signed(value)}</Text>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function Level({ label, index, premium, color }: { label: string; index: number; premium?: number; color: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.level}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.levelIndex, { color }]}>{num(index)}</Text>
      {premium === undefined ? null : <Text style={styles.levelPremium}>{rs(premium)}</Text>}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  heroTitle: { color: c.text, fontSize: 22, fontWeight: '800', marginTop: 6 },
  heroSub: { color: c.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  error: { color: c.danger, fontSize: 12, marginVertical: 6 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 6 },
  label: { color: c.text, fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  chip: { flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, borderColor: c.line, alignItems: 'center' },
  chipOn: { borderColor: c.accent, backgroundColor: c.accentDim },
  chipText: { color: c.muted, fontSize: 11, fontWeight: '700' },
  chipTextOn: { color: c.accent },
  chipHint: { color: c.quiet, fontSize: 9, marginTop: 2 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 10 },
  accentBar: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  index: { color: c.text, fontSize: 17, fontWeight: '800', letterSpacing: 0.5 },
  muted: { color: c.quiet, fontSize: 11 },
  callBox: { alignItems: 'flex-end', gap: 4 },
  callBadge: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: 99 },
  callText: { fontSize: 13, fontWeight: '900', letterSpacing: 0.6 },
  gauge: { height: 10, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), position: 'relative' },
  gaugeBand: { position: 'absolute', top: 0, bottom: 0, width: '32.5%', borderRadius: 99 },
  gaugeMark: { position: 'absolute', top: -4, width: 4, height: 18, marginLeft: -2, borderRadius: 3 },
  gaugeLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, marginBottom: 8 },
  score: { color: c.text, fontSize: 15, fontWeight: '800' },
  part: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 3 },
  partLabel: { color: c.muted, fontSize: 11, width: 66 },
  partTrack: { flex: 1, height: 6, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), position: 'relative', overflow: 'hidden' },
  partFill: { position: 'absolute', top: 0, bottom: 0 },
  partMid: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: c.line },
  partValue: { color: c.text, fontSize: 11, fontWeight: '700', width: 36, textAlign: 'right' },
  bars: { flexDirection: 'row', height: 44, marginVertical: 10, borderRadius: 8, backgroundColor: alpha(c.muted, 0.08), overflow: 'hidden', paddingHorizontal: 2 },
  barCell: { flex: 1, marginHorizontal: 0.5, position: 'relative' },
  bar: { position: 'absolute', left: 0, right: 0, borderRadius: 1 },
  facts: { flexDirection: 'row', gap: 6, marginVertical: 8 },
  fact: { flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 6 },
  factLabel: { color: c.quiet, fontSize: 9, letterSpacing: 0.6, textTransform: 'uppercase' },
  factValue: { color: c.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
  plan: { borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 10, marginBottom: 8, backgroundColor: alpha(c.muted, 0.06) },
  planHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  planTitle: { color: c.text, fontSize: 12, fontWeight: '700' },
  planPremium: { color: '#e7b66c', fontSize: 12, fontWeight: '800' },
  planGrid: { flexDirection: 'row' },
  level: { flex: 1, alignItems: 'center', gap: 2 },
  levelIndex: { fontSize: 12, fontWeight: '800' },
  levelPremium: { color: c.muted, fontSize: 11 },
  reason: { color: c.muted, fontSize: 11, lineHeight: 16 },
  note: { color: '#e7b66c', fontSize: 11, marginTop: 3 },
  ai: { color: c.text, fontSize: 12, marginTop: 8, padding: 9, borderRadius: 9, backgroundColor: alpha(c.accent, 0.1) },
  newsToggle: { color: c.muted, fontSize: 11, marginTop: 8, fontWeight: '600' },
  headline: { fontSize: 11, marginTop: 5, lineHeight: 15 },
  alertRow: { paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
  alertTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertIndex: { color: c.text, fontSize: 13, fontWeight: '700' },
  alertTime: { color: c.quiet, fontSize: 11, marginLeft: 'auto' },
  alertLine: { color: c.muted, fontSize: 11, marginTop: 3 },
  statRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  statBox: { flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: 9, padding: 8 },
  statValue: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  statSub: { color: c.muted, fontSize: 10, marginTop: 2 },
  tradePnl: { marginLeft: 'auto', fontSize: 13, fontWeight: '800' },
  highText: { color: '#e7b66c', fontWeight: '700' },
});
