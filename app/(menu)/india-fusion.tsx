import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { alpha, Badge, EmptyBox, HeroCard, Kicker, SectionTitle } from '@/components/IndiaUi';
import { IndiaFusionAutoTrade } from '@/components/IndiaFusionAutoTrade';
import { IndiaFusionBacktest } from '@/components/IndiaFusionBacktest';
import { ChatPicker, type TelegramChat } from '@/components/TelegramChatPicker';
import { TelegramOnly } from '@/components/TelegramOnly';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { usePlanAccess } from '@/lib/plan-access';
import {
  ALERT_UNTIL_CHOICES, alertUntilLabel, decisionLabel, EXIT_LABEL, FUSION_INDICES, fusionDayTime, fusionFetch, fusionTime, type FusionDecision, type FusionOverview,
  type FusionSetting, type FusionSnapshot, type FusionTrade, type FusionTradeStats,
} from '@/lib/india-fusion';

const REFRESH_MS = 30_000;
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));
const rs = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`);
const signed = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}`);
const tone = (decision: FusionDecision) => (decision === 'BUY_CE' ? 'good' : decision === 'BUY_PE' ? 'bad' : 'neutral');

/** India Fusion AI: NIFTY, BANKNIFTY and SENSEX scored from candles, the option chain and news. Staff, and plans that include it. */
export default function IndiaFusionScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token, user } = useAuth();
  const access = usePlanAccess();
  const isStaff = user?.role === 'admin' || user?.role === 'super_admin';
  /** Sold with the India plan and add-on (never free); staff always have it. */
  const allowed = isStaff || access.paidFeatures.includes('india_fusion');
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
    if (!token || !allowed) return;
    apiFetch<TelegramChat[]>('/telegram-group-signals/groups', { token, skipLoader: true })
      .then((rows) => setGroups(Array.isArray(rows) ? rows.map(({ chatId, title }) => ({ chatId: String(chatId), title })) : []))
      .catch(() => setGroups([]));
  }, [token, allowed]);

  const load = useCallback(async () => {
    if (!token || !allowed) return;
    try {
      const next = await fusionFetch<FusionOverview>('', token);
      setData(next);
      setDraft((old) => old ?? next.setting);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India Fusion AI.');
    }
  }, [token, allowed]);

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
        alertUntil: next.alertUntil, slTrail: Boolean(next.slTrail),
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

  if (!allowed) {
    if (!access.loaded) return <Screen><ActivityIndicator color={colors.accent} /></Screen>;
    return (
      <Screen>
        <HeroCard>
          <Kicker>INDIA FUSION AI</Kicker>
          <Text style={styles.heroTitle}>Not in your plan</Text>
          <Text style={styles.heroSub}>
            It scores NIFTY, BANKNIFTY and SENSEX from candles, the option chain and news, and sends BUY CE / BUY PE alerts with paper trades. It comes with the India plan and add-on.
          </Text>
          <PrimaryButton label="See plans" onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: 'india_fusion' } })} />
        </HeroCard>
      </Screen>
    );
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

  const all = data.paper.stats.all;
  const pnlColor = (value: number) => (value > 0 ? colors.accent : value < 0 ? colors.danger : colors.text);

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
        <View style={styles.heroGlow2} pointerEvents="none" />
        <Kicker live={data.marketOpen}>{data.marketOpen ? 'LIVE · SCANS EVERY 5 MIN' : 'MARKET CLOSED'}</Kicker>
        <View>
          <Text style={styles.heroTitle}>India Fusion <Text style={styles.heroTitleAi}>AI</Text></Text>
          <Text style={styles.heroSub}>Candles, option chain and news fused into one BUY CE / BUY PE / WAIT call.</Text>
        </View>
        <View style={styles.heroStats}>
          <View style={styles.heroMoney}>
            <Text style={styles.heroLabel}>PAPER P&L · ALL TIME</Text>
            <Text style={[styles.heroPnl, { color: pnlColor(all.netPnl) }]} numberOfLines={1} adjustsFontSizeToFit>{money(all.netPnl)}</Text>
            <Text style={styles.heroLine}>
              30 days <Text style={{ color: pnlColor(data.paper.stats.month.netPnl), fontWeight: '700' }}>{money(data.paper.stats.month.netPnl)}</Text>
              {'  ·  '}Today <Text style={{ color: pnlColor(data.paper.stats.today.netPnl), fontWeight: '700' }}>{money(data.paper.stats.today.netPnl)}</Text>
            </Text>
          </View>
          <View style={[styles.ring, { borderColor: all.trades ? alpha(colors.accent, 0.85) : colors.line }]}>
            <Text style={styles.ringValue}>{all.trades ? `${all.winRate}%` : '—'}</Text>
            <Text style={styles.ringLabel}>{all.trades} trades</Text>
          </View>
        </View>
        <View style={styles.pills}>
          <Badge label={data.dataAvailable ? '● Market data' : '○ Market data off'} tone={data.dataAvailable ? 'good' : 'bad'} />
          <Badge label={data.aiAvailable ? '● AI explain' : '○ AI off'} tone={data.aiAvailable ? 'good' : 'neutral'} />
          <Badge label={`${sentToday} alerts today`} />
          <Badge label="Staff · paper" tone="warn" />
        </View>
        <PrimaryButton label="⚡ Score now" loading={busy === 'refresh'} disabled={busy !== ''} onPress={() => void scoreNow()} />
      </HeroCard>

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
      {notice ? <Hint>{notice}</Hint> : null}

      {FUSION_INDICES.map((index) => (
        <IndexCard key={index} index={index} row={byIndex.get(index)} timeline={data.timeline[index] ?? []} />
      ))}

      <PaperTrades paper={data.paper} />

      {token ? <IndiaFusionBacktest token={token} alertUntil={draft.alertUntil} /> : null}

      <Card>
        <SectionTitle title="Alert settings" right={<Badge label={draft.enabled ? 'ON' : 'OFF'} tone={draft.enabled ? 'good' : 'neutral'} />} />
        <SettingRow title="Send alerts" hint="On a new BUY CE / BUY PE">
          <Switch value={draft.enabled} disabled={busy !== ''} onValueChange={(value) => void save({ enabled: value })}
            trackColor={{ true: colors.accent, false: colors.line }} />
        </SettingRow>
        <View>
          <Text style={styles.label}>Indices</Text>
          <View style={styles.seg}>
            {FUSION_INDICES.map((index) => {
              const on = draft.underlyings.includes(index);
              return (
                <Pressable
                  key={index} disabled={busy !== ''} style={[styles.segItem, on && styles.segOn]}
                  onPress={() => void save({ underlyings: on ? draft.underlyings.filter((row) => row !== index) : [...draft.underlyings, index] })}
                >
                  <Text style={[styles.segText, on && styles.segTextOn]}>{on ? '✓ ' : ''}{index}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View>
          <Text style={styles.label}>Alerts until</Text>
          <View style={styles.seg}>
            {ALERT_UNTIL_CHOICES.map((choice) => {
              const on = draft.alertUntil === choice.value;
              return (
                <Pressable key={choice.value} disabled={busy !== ''} style={[styles.segItem, on && styles.segOn]} onPress={() => void save({ alertUntil: choice.value })}>
                  <Text style={[styles.segText, on && styles.segTextOn]}>{choice.label}</Text>
                  <Text style={[styles.segHint, on && styles.segTextOn]}>{choice.hint}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <SettingRow title="SL trail at TP1" hint="At TP1 the SL moves to the entry. New alerts and paper trades only">
          <Switch value={Boolean(draft.slTrail)} disabled={busy !== ''} onValueChange={(value) => void save({ slTrail: value })}
            trackColor={{ true: colors.accent, false: colors.line }} />
        </SettingRow>
        <SettingRow title="AI explanation" hint={data.aiAvailable ? 'Short reason added to each alert' : 'No AI key on the server'}>
          <Switch value={draft.aiExplain} disabled={busy !== '' || !data.aiAvailable} onValueChange={(value) => void save({ aiExplain: value })}
            trackColor={{ true: colors.accent, false: colors.line }} />
        </SettingRow>
        <TelegramOnly>
          <View>
            <Text style={styles.label}>Telegram group</Text>
            <ChatPicker
              value={draft.telegramChatId} onChange={(chat) => setDraft({ ...draft, telegramChatId: chat })} groups={groups ?? []}
              emptyLabel="India alerts group (default)" label="Telegram group for India Fusion alerts"
            />
          </View>
          {groups && groups.length === 0 ? (
            <Hint>No groups found. Connect Telegram and tap Sync groups under Telegram auto trade, or pick “Enter a chat ID…”.</Hint>
          ) : null}
        </TelegramOnly>
        <PrimaryButton label="Save settings" loading={busy === 'save'} disabled={busy !== ''} onPress={() => void save({})} />
        {draft.lastError ? <Text style={styles.error}>{draft.lastError}</Text> : null}
        <Hint>{`A new BUY CE / BUY PE is sent from 9:30 AM to ${alertUntilLabel(draft.alertUntil)}, at most every 15 minutes per index.`}</Hint>
      </Card>

      {token ? <IndiaFusionAutoTrade token={token} /> : null}

      <Card>
        <SectionTitle title="Alerts sent" count={data.alerts.length} />
        {data.alerts.length === 0 ? <EmptyBox>No alert yet.</EmptyBox> : (
          <View style={styles.timeline}>
            {data.alerts.map((row, at) => {
              const color = row.decision === 'BUY_CE' ? colors.accent : row.decision === 'BUY_PE' ? colors.danger : colors.muted;
              return (
                <View key={row.id} style={styles.tlRow}>
                  <View style={styles.tlRail}>
                    <View style={[styles.tlDot, { backgroundColor: color, shadowColor: color }]} />
                    {at < data.alerts.length - 1 ? <View style={styles.tlLine} /> : null}
                  </View>
                  <View style={styles.tlBody}>
                    <View style={styles.alertTop}>
                      <Text style={styles.alertIndex}>{row.underlying}</Text>
                      <Badge label={decisionLabel(row.decision)} tone={tone(row.decision)} />
                      <Text style={styles.alertTime}>{fusionDayTime(row.at)}</Text>
                    </View>
                    <Text style={styles.alertLine}>
                      Score <Text style={{ color, fontWeight: '800' }}>{signed(row.score)}</Text> · Spot {num(row.spot)}
                      {row.plan?.strike ? ` · ${row.plan.strike} ${row.plan.optionType} ${rs(row.plan.premiumEntry)}` : ''}
                    </Text>
                    {row.plan ? <Text style={styles.alertLine}>SL {num(row.plan.stop)} · TP1 {num(row.plan.target1)} · TP2 {num(row.plan.target2)}</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>
      <Hint>Technical 60% · option chain 25% · news 15%. Premiums are estimates. Alerts only — not investment advice.</Hint>
    </Screen>
  );
}

function SettingRow({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.settingRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.settingHint}>{hint}</Text>
      </View>
      {children}
    </View>
  );
}

function IndexCard({ index, row, timeline }: {
  index: string; row?: FusionSnapshot; timeline: Array<{ at: number; score: number }>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [showWhy, setShowWhy] = useState(false);
  const [showNews, setShowNews] = useState(false);
  if (!row) {
    return (
      <View style={styles.glowCard}>
        <Text style={styles.index}>{index}</Text>
        <EmptyBox>No scan yet. Tap Score now.</EmptyBox>
      </View>
    );
  }
  const live = row.decision !== 'WAIT';
  const accent = row.decision === 'BUY_CE' ? colors.accent : row.decision === 'BUY_PE' ? colors.danger : colors.muted;
  const plan = row.plan;
  const reasons = [...(row.reasons?.technical ?? []), ...(row.reasons?.options ?? []), ...(row.reasons?.news ?? [])];
  const marker = Math.min(100, Math.max(0, (row.score + 100) / 2));
  return (
    <View style={[styles.glowCard, live && { borderColor: alpha(accent, 0.55), shadowColor: accent, shadowOpacity: 0.35 }]}>
      <View style={[styles.cardGlow, { backgroundColor: alpha(accent, live ? 0.16 : 0.06) }]} pointerEvents="none" />
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.index}>{index}</Text>
          <Text style={styles.muted}>
            Spot <Text style={styles.spot}>{num(row.spot)}</Text> · {fusionTime(row.at)}{row.source === 'MANUAL' ? ' · manual' : ''}
          </Text>
        </View>
        <View style={styles.callBox}>
          <View style={styles.scoreRow}>
            <Text style={[styles.bigScore, { color: live ? accent : colors.text }]}>{signed(row.score)}</Text>
            <Text style={styles.scoreMax}>/100</Text>
          </View>
          <View style={[styles.callBadge, live
            ? { backgroundColor: accent, shadowColor: accent, shadowOpacity: 0.6, shadowRadius: 10, elevation: 4 }
            : { backgroundColor: alpha(colors.muted, 0.15) }]}>
            <Text style={[styles.callText, { color: live ? colors.bg : colors.muted }]}>{decisionLabel(row.decision)}</Text>
          </View>
        </View>
      </View>

      <View>
        <View style={styles.gauge}>
          <View style={[styles.gaugeZone, { flex: 32.5, backgroundColor: alpha(colors.danger, 0.45) }]} />
          <View style={[styles.gaugeZone, { flex: 35, backgroundColor: alpha(colors.muted, 0.14) }]} />
          <View style={[styles.gaugeZone, { flex: 32.5, backgroundColor: alpha(colors.accent, 0.45) }]} />
          <View style={[styles.gaugeHalo, { left: `${marker}%`, backgroundColor: alpha(accent === colors.muted ? colors.text : accent, 0.25) }]} />
          <View style={[styles.gaugeDot, { left: `${marker}%`, borderColor: live ? accent : colors.text }]} />
        </View>
        <View style={styles.gaugeLabels}>
          <Text style={[styles.gaugeText, { color: colors.danger }]}>BUY PE</Text>
          <Text style={styles.gaugeText}>WAIT</Text>
          <Text style={[styles.gaugeText, { color: colors.accent }]}>BUY CE</Text>
        </View>
      </View>

      <View>
        <View style={styles.confHead}>
          <Text style={styles.factLabel}>Confidence</Text>
          <Text style={styles.confValue}>{row.confidence}%</Text>
        </View>
        <View style={styles.confTrack}>
          <View style={[styles.confFill, { width: `${Math.min(100, row.confidence)}%`, backgroundColor: live ? accent : colors.muted }]} />
        </View>
      </View>

      <View style={styles.parts}>
        <Part label="Technical" weight="60%" value={row.technical} />
        <Part label="Options" weight="25%" value={row.options} />
        <Part label="News" weight="15%" value={row.news} />
      </View>

      {timeline.length > 1 ? (
        <View>
          <Text style={styles.factLabel}>Score today</Text>
          <View style={styles.bars}>
            <View style={styles.barsMid} />
            {timeline.slice(-48).map((point) => (
              <View key={point.at} style={styles.barCell}>
                <View style={[styles.bar, {
                  height: `${Math.max(3, Math.abs(point.score) / 2)}%`,
                  backgroundColor: alpha(point.score >= 0 ? colors.accent : colors.danger, Math.abs(point.score) >= 35 ? 1 : 0.55),
                  ...(point.score >= 0 ? { bottom: '50%' } : { top: '50%' }),
                }]} />
              </View>
            ))}
          </View>
          <View style={styles.barsAxis}>
            <Text style={styles.muted}>{fusionTime(timeline[Math.max(0, timeline.length - 48)].at)}</Text>
            <Text style={styles.muted}>{fusionTime(timeline[timeline.length - 1].at)}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.facts}>
        <Fact label="PCR" value={row.pcr === undefined ? '—' : String(row.pcr)} />
        <Fact label="Support" value={num(row.support)} color={colors.accent} />
        <Fact label="Resist." value={num(row.resistance)} color={colors.danger} />
        <Fact label={row.expiryDay ? 'Expiry · today' : 'Expiry'} value={row.expiry?.slice(5) ?? '—'} color={row.expiryDay ? AMBER : undefined} />
      </View>

      {plan ? (
        <View style={[styles.ticket, { borderColor: alpha(accent, live ? 0.5 : 0.25) }]}>
          <View style={styles.ticketHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.factLabel}>{live ? 'Trade plan' : 'Index levels'}</Text>
              <Text style={styles.ticketTitle}>{plan.strike ? `${index} ${plan.strike} ${plan.optionType}` : index}</Text>
            </View>
            {plan.premiumEntry ? (
              <View style={styles.ticketPrice}>
                <Text style={styles.factLabel}>Entry</Text>
                <Text style={styles.planPremium}>{rs(plan.premiumEntry)}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.ticketCut}>
            <View style={[styles.notch, styles.notchLeft]} />
            <View style={styles.dash} />
            <View style={[styles.notch, styles.notchRight]} />
          </View>
          <View style={styles.planGrid}>
            <Level label="Stop loss" index={plan.stop} premium={plan.premiumEntry ? plan.premiumStop : undefined} color={colors.danger} />
            <Level label="TP1 · 1:1" index={plan.target1} premium={plan.premiumEntry ? plan.premiumTarget1 : undefined} color={colors.text} />
            <Level label="TP2 · 1:2" index={plan.target2} premium={plan.premiumEntry ? plan.premiumTarget2 : undefined} color={colors.accent} />
          </View>
        </View>
      ) : null}

      {row.explanation ? (
        <View style={styles.ai}>
          <Text style={styles.aiHead}>🧠 AI view</Text>
          <Text style={styles.aiText}>{row.explanation}</Text>
        </View>
      ) : null}
      {(row.reasons?.notes ?? []).map((note) => <Text key={note} style={styles.note}>⚠️ {note}</Text>)}

      {reasons.length ? (
        <View>
          <Pressable onPress={() => setShowWhy(!showWhy)} style={styles.toggle}>
            <Text style={styles.toggleText}>{showWhy ? '▾' : '▸'} Why this call</Text>
            <Text style={styles.muted}>{reasons.length}</Text>
          </Pressable>
          {showWhy ? reasons.map((reason) => <Text key={reason} style={styles.reason}>• {reason}</Text>) : null}
        </View>
      ) : null}
      {row.headlines?.length ? (
        <View>
          <Pressable onPress={() => setShowNews(!showNews)} style={styles.toggle}>
            <Text style={styles.toggleText}>{showNews ? '▾' : '▸'} Headlines</Text>
            <Text style={styles.muted}>{row.headlines.length}</Text>
          </Pressable>
          {showNews ? row.headlines.map((item) => {
            const color = item.tone > 0 ? colors.accent : item.tone < 0 ? colors.danger : colors.muted;
            return (
              <Pressable key={item.title} disabled={!item.url} onPress={() => item.url && void Linking.openURL(item.url)} style={[styles.headlineRow, { borderLeftColor: color }]}>
                <Text style={styles.headline}>{item.title}</Text>
                <Text style={styles.muted}>{item.source}</Text>
              </Pressable>
            );
          }) : null}
        </View>
      ) : null}
    </View>
  );
}

const AMBER = '#e7b66c';
const money = (value?: number) => (value === undefined ? '—' : `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`);
const pts = (value?: number) => (value === undefined ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value * 10) / 10)} pts`);
const highOf = (trade: FusionTrade) => Math.max(trade.premiumHigh ?? 0, trade.premiumExit ?? 0, trade.lastPrice ?? 0);

/** Phase 2: every alert paper-traded on its ATM option (1 lot), with totals. */
function PaperTrades({ paper }: { paper: FusionOverview['paper'] }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Card>
      <SectionTitle title="Paper trades" count={paper.open.length + paper.recent.length} />
      <View style={styles.statRow}>
        <StatBox label="Today" stats={paper.stats.today} />
        <StatBox label="30 days" stats={paper.stats.month} />
        <StatBox label="All time" stats={paper.stats.all} />
      </View>
      {paper.open.length ? <Text style={styles.subHead}>● Open now</Text> : null}
      {paper.open.map((trade) => <OpenTrade key={trade.id} trade={trade} />)}
      {paper.recent.length === 0 && paper.open.length === 0 ? <EmptyBox>No paper trade yet. Each new alert opens one.</EmptyBox> : null}
      {paper.recent.length ? <Text style={styles.subHead}>Closed</Text> : null}
      <View>
        {paper.recent.map((trade) => <ClosedTrade key={trade.id} trade={trade} />)}
      </View>
      <Hint>ATM option at the real price · 1 lot · P&L net of estimated charges. No orders.</Hint>
    </Card>
  );
}

function StatBox({ label, stats }: { label: string; stats: FusionTradeStats }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const color = stats.netPnl > 0 ? colors.accent : stats.netPnl < 0 ? colors.danger : colors.muted;
  return (
    <View style={[styles.statBox, { borderLeftColor: color, backgroundColor: alpha(color, 0.07) }]}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.statValue, { color: stats.netPnl ? color : colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {money(stats.netPnl)}
      </Text>
      <View style={styles.winTrack}>
        <View style={[styles.winFill, { width: `${stats.trades ? stats.winRate : 0}%` }]} />
      </View>
      <Text style={styles.statSub}>{stats.trades} trades · {stats.winRate}% won</Text>
    </View>
  );
}

function OpenTrade({ trade }: { trade: FusionTrade }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const result = trade.livePnl ?? 0;
  const color = result > 0 ? colors.accent : result < 0 ? colors.danger : colors.muted;
  const place = (value: number) => Math.min(100, Math.max(0, ((value - trade.spotStop) / (trade.spotTarget2 - trade.spotStop || 1)) * 100));
  const now = trade.lastSpot ?? trade.spotEntry;
  return (
    <View style={[styles.openCard, { borderColor: alpha(color, 0.45) }]}>
      <View style={styles.alertTop}>
        <Text style={styles.alertIndex}>{trade.underlying} {trade.strike} {trade.optionType}</Text>
        <Badge label={trade.target1Done ? 'TP1 ✓' : 'Open'} tone="warn" />
        <Text style={[styles.tradePnl, { color }]}>{money(trade.livePnl)}</Text>
      </View>
      <Text style={styles.alertLine}>
        {fusionTime(trade.entryAt)} · {rs(trade.premiumEntry)} → <Text style={{ color: colors.text, fontWeight: '700' }}>{rs(trade.lastPrice)}</Text>
        {' · '}<Text style={{ color }}>{pts(trade.livePoints)}</Text> · 🚀 <Text style={styles.highText}>{rs(highOf(trade))}</Text>
      </Text>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${place(now)}%`, backgroundColor: alpha(color, 0.5) }]} />
        <View style={[styles.trackMark, { left: `${place(trade.spotEntry)}%`, backgroundColor: colors.text }]} />
        <View style={[styles.trackMark, { left: `${place(trade.spotTarget1)}%`, backgroundColor: trade.target1Done ? colors.accent : colors.muted }]} />
        <View style={[styles.trackNow, { left: `${place(now)}%`, backgroundColor: color, shadowColor: color }]} />
      </View>
      <View style={styles.trackLabels}>
        <Text style={[styles.muted, { color: colors.danger }]}>{trade.slTrail && trade.target1Done ? `SL at entry ${num(trade.spotEntry)}` : `SL ${num(trade.spotStop)}`}</Text>
        <Text style={styles.muted}>TP1 {num(trade.spotTarget1)}{trade.target1Done ? ' ✓' : ''}</Text>
        <Text style={[styles.muted, { color: colors.accent }]}>TP2 {num(trade.spotTarget2)}</Text>
      </View>
    </View>
  );
}

function ClosedTrade({ trade }: { trade: FusionTrade }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const result = trade.netPnl ?? 0;
  const color = result > 0 ? colors.accent : result < 0 ? colors.danger : colors.muted;
  return (
    <View style={[styles.closedRow, { borderLeftColor: color }]}>
      <View style={styles.alertTop}>
        <Text style={styles.alertIndex}>{trade.underlying} {trade.strike} {trade.optionType}</Text>
        <View style={[styles.exitPill, { backgroundColor: alpha(color, 0.15) }]}>
          <Text style={[styles.exitText, { color }]}>{EXIT_LABEL[trade.exitReason ?? ''] ?? '—'}</Text>
        </View>
        <Text style={[styles.tradePnl, { color }]}>{money(trade.netPnl)}</Text>
      </View>
      <Text style={styles.alertLine}>
        {fusionDayTime(trade.entryAt)} · {rs(trade.premiumEntry)} → {rs(trade.premiumExit)} · <Text style={{ color }}>{pts(trade.points)}</Text>
        {' · '}🚀 <Text style={styles.highText}>{rs(highOf(trade))}</Text>
      </Text>
    </View>
  );
}

function Part({ label, weight, value }: { label: string; weight: string; value?: number }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const width = value === undefined ? 0 : Math.min(50, Math.abs(value) / 2);
  const color = (value ?? 0) < 0 ? colors.danger : colors.accent;
  return (
    <View style={styles.part}>
      <View style={styles.partName}>
        <Text style={styles.partLabel}>{label}</Text>
        <Text style={styles.partWeight}>{weight}</Text>
      </View>
      <View style={styles.partTrack}>
        <View style={[styles.partFill, {
          width: `${width}%`, backgroundColor: color,
          ...((value ?? 0) < 0 ? { right: '50%' } : { left: '50%' }),
        }]} />
        <View style={styles.partMid} />
      </View>
      <Text style={[styles.partValue, { color: value ? color : colors.muted }]}>{signed(value)}</Text>
    </View>
  );
}

function Fact({ label, value, color }: { label: string; value: string; color?: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel} numberOfLines={1}>{label}</Text>
      <Text style={[styles.factValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

function Level({ label, index, premium, color }: { label: string; index: number; premium?: number; color: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.level, { borderBottomColor: color, backgroundColor: alpha(color, 0.08) }]}>
      <Text style={styles.factLabel} numberOfLines={1}>{label}</Text>
      <Text style={[styles.levelIndex, { color }]} numberOfLines={1} adjustsFontSizeToFit>{num(index)}</Text>
      {premium === undefined ? null : <Text style={styles.levelPremium}>{rs(premium)}</Text>}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  heroGlow2: { position: 'absolute', bottom: -110, left: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: alpha(AMBER, 0.07) },
  heroTitle: { color: c.text, fontSize: 26, fontWeight: '900', letterSpacing: 0.3 },
  heroTitleAi: { color: c.accent },
  heroSub: { color: c.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  heroStats: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 14, backgroundColor: alpha(c.bg, 0.55), borderWidth: 1, borderColor: c.line },
  heroMoney: { flex: 1, minWidth: 0 },
  heroLabel: { color: c.quiet, fontSize: 9, letterSpacing: 1.2, fontWeight: '700' },
  heroPnl: { fontSize: 30, fontWeight: '900', marginTop: 2 },
  heroLine: { color: c.muted, fontSize: 11, marginTop: 2 },
  ring: { width: 74, height: 74, borderRadius: 37, borderWidth: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(c.accent, 0.06) },
  ringValue: { color: c.text, fontSize: 17, fontWeight: '900' },
  ringLabel: { color: c.quiet, fontSize: 8, marginTop: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  error: { color: c.danger, fontSize: 12, marginVertical: 6 },
  label: { color: c.text, fontSize: 13, fontWeight: '700', marginBottom: 6 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: alpha(c.muted, 0.05) },
  settingHint: { color: c.quiet, fontSize: 11, marginTop: -3 },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: alpha(c.muted, 0.06), gap: 3 },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segOn: { backgroundColor: c.accentDim, borderWidth: 1, borderColor: alpha(c.accent, 0.6) },
  segText: { color: c.muted, fontSize: 11, fontWeight: '800' },
  segTextOn: { color: c.accent },
  segHint: { color: c.quiet, fontSize: 9, marginTop: 2 },
  glowCard: {
    overflow: 'hidden', padding: 16, gap: 14, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.panel,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  cardGlow: { position: 'absolute', top: -120, right: -100, width: 260, height: 260, borderRadius: 130 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  index: { color: c.text, fontSize: 20, fontWeight: '900', letterSpacing: 0.8 },
  spot: { color: c.text, fontWeight: '700' },
  muted: { color: c.quiet, fontSize: 11 },
  callBox: { alignItems: 'flex-end', gap: 6 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end' },
  bigScore: { fontSize: 30, fontWeight: '900', lineHeight: 32 },
  scoreMax: { color: c.quiet, fontSize: 11, marginLeft: 2, marginBottom: 3 },
  callBadge: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 99, shadowOffset: { width: 0, height: 0 } },
  callText: { fontSize: 13, fontWeight: '900', letterSpacing: 0.8 },
  gauge: { height: 12, borderRadius: 99, flexDirection: 'row', gap: 2, position: 'relative' },
  gaugeZone: { borderRadius: 99 },
  gaugeHalo: { position: 'absolute', top: -8, width: 28, height: 28, marginLeft: -14, borderRadius: 14 },
  gaugeDot: { position: 'absolute', top: -4, width: 20, height: 20, marginLeft: -10, borderRadius: 10, borderWidth: 4, backgroundColor: c.panel },
  gaugeLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  gaugeText: { color: c.quiet, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  confHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  confValue: { color: c.text, fontSize: 11, fontWeight: '800' },
  confTrack: { height: 5, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), overflow: 'hidden' },
  confFill: { height: '100%', borderRadius: 99 },
  parts: { gap: 7, padding: 10, borderRadius: 12, backgroundColor: alpha(c.muted, 0.06) },
  part: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partName: { width: 74 },
  partLabel: { color: c.text, fontSize: 11, fontWeight: '600' },
  partWeight: { color: c.quiet, fontSize: 9 },
  partTrack: { flex: 1, height: 7, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), position: 'relative', overflow: 'hidden' },
  partFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 99 },
  partMid: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: c.line },
  partValue: { fontSize: 12, fontWeight: '800', width: 36, textAlign: 'right' },
  bars: { flexDirection: 'row', height: 52, marginTop: 6, borderRadius: 10, backgroundColor: alpha(c.muted, 0.07), overflow: 'hidden', paddingHorizontal: 3, position: 'relative' },
  barsMid: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: c.line },
  barCell: { flex: 1, marginHorizontal: 0.6, position: 'relative' },
  bar: { position: 'absolute', left: 0, right: 0, borderRadius: 2 },
  barsAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  facts: { flexDirection: 'row', gap: 6 },
  fact: { flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 7, backgroundColor: alpha(c.bg, 0.4) },
  factLabel: { color: c.quiet, fontSize: 9, letterSpacing: 0.7, textTransform: 'uppercase', fontWeight: '700' },
  factValue: { color: c.text, fontSize: 13, fontWeight: '800', marginTop: 2 },
  ticket: { borderWidth: 1, borderRadius: 14, backgroundColor: alpha(c.bg, 0.5), overflow: 'hidden' },
  ticketHead: { flexDirection: 'row', alignItems: 'center', padding: 12, paddingBottom: 8 },
  ticketTitle: { color: c.text, fontSize: 14, fontWeight: '800', marginTop: 2 },
  ticketPrice: { alignItems: 'flex-end' },
  ticketCut: { flexDirection: 'row', alignItems: 'center', height: 14 },
  notch: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.panel },
  notchLeft: { marginLeft: -7 },
  notchRight: { marginRight: -7 },
  dash: { flex: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.line, marginHorizontal: 4 },
  planPremium: { color: AMBER, fontSize: 16, fontWeight: '900', marginTop: 2 },
  planGrid: { flexDirection: 'row', gap: 6, padding: 10, paddingTop: 6 },
  level: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 9, borderBottomWidth: 3 },
  levelIndex: { fontSize: 14, fontWeight: '900' },
  levelPremium: { color: c.muted, fontSize: 11, fontWeight: '600' },
  ai: { padding: 11, borderRadius: 12, backgroundColor: alpha(c.accent, 0.08), borderWidth: 1, borderColor: alpha(c.accent, 0.25) },
  aiHead: { color: c.accent, fontSize: 11, fontWeight: '800', marginBottom: 4 },
  aiText: { color: c.text, fontSize: 12, lineHeight: 18 },
  note: { color: AMBER, fontSize: 11 },
  toggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: c.line },
  toggleText: { color: c.text, fontSize: 12, fontWeight: '700' },
  reason: { color: c.muted, fontSize: 11, lineHeight: 17, marginTop: 5, paddingHorizontal: 4 },
  headlineRow: { marginTop: 6, paddingLeft: 9, borderLeftWidth: 3, gap: 2 },
  headline: { color: c.text, fontSize: 11, lineHeight: 15 },
  timeline: { gap: 0 },
  tlRow: { flexDirection: 'row', gap: 10 },
  tlRail: { width: 14, alignItems: 'center' },
  tlDot: { width: 11, height: 11, borderRadius: 6, marginTop: 4, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  tlLine: { flex: 1, width: 2, backgroundColor: c.line, marginTop: 3 },
  tlBody: { flex: 1, paddingBottom: 14 },
  alertTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertIndex: { color: c.text, fontSize: 13, fontWeight: '800' },
  alertTime: { color: c.quiet, fontSize: 11, marginLeft: 'auto' },
  alertLine: { color: c.muted, fontSize: 11, marginTop: 4, lineHeight: 16 },
  subHead: { color: c.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  statRow: { flexDirection: 'row', gap: 6 },
  statBox: { flex: 1, borderRadius: 11, padding: 9, borderLeftWidth: 3 },
  statValue: { fontSize: 16, fontWeight: '900', marginTop: 3 },
  winTrack: { height: 4, borderRadius: 99, backgroundColor: alpha(c.danger, 0.3), overflow: 'hidden', marginTop: 6 },
  winFill: { height: '100%', backgroundColor: c.accent },
  statSub: { color: c.muted, fontSize: 9, marginTop: 4 },
  openCard: { borderWidth: 1, borderRadius: 14, padding: 12, backgroundColor: alpha(c.bg, 0.45) },
  track: { height: 8, borderRadius: 99, backgroundColor: alpha(c.muted, 0.15), marginTop: 14, position: 'relative' },
  trackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 99 },
  trackMark: { position: 'absolute', top: -3, width: 2, height: 14, marginLeft: -1, borderRadius: 1 },
  trackNow: { position: 'absolute', top: -5, width: 18, height: 18, marginLeft: -9, borderRadius: 9, borderWidth: 3, borderColor: c.panel, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  trackLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  closedRow: { paddingVertical: 9, paddingLeft: 10, borderLeftWidth: 3, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line, marginBottom: 2 },
  exitPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  exitText: { fontSize: 10, fontWeight: '800' },
  tradePnl: { marginLeft: 'auto', fontSize: 14, fontWeight: '900' },
  highText: { color: AMBER, fontWeight: '700' },
});
