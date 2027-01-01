import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { BulkLine } from '@/components/IndiaBulk';
import { IndiaDailyReport } from '@/components/IndiaDailyReport';
import { IndiaIndexPicker, IndiaStrategyPicker } from '@/components/IndiaIndexPicker';
import { alpha, Badge, EmptyBox, SectionTitle } from '@/components/IndiaUi';
import { ChatPicker, type TelegramChat } from '@/components/TelegramChatPicker';
import { TelegramOnly } from '@/components/TelegramOnly';
import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import { useYearResults, YearResultBox, YearSortChips } from '@/components/YearResult';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { indiaFetch, istTime } from '@/lib/india-auto-trade';
import {
  addForEach, changeEach, combos, initialPicks, initialStrategies, joinResults, pickerNotes, picksValid, raisedNote, rowBody, type Combo,
} from '@/lib/india-index-picks';
import { sortByYear, YEAR_NOTES, type YearResult, type YearSort } from '@/lib/year-results';
import {
  alertsFetch, pointsText, signalStatus, type AlertSetting, type AlertsOverview, type AlertStrategy,
} from '@/lib/india-strategies';

const REFRESH_MS = 10_000;
const INDEX_COLORS: Record<string, string> = { NIFTY: '#7fb4ff', BANKNIFTY: '#c49bff', SENSEX: '#ffb36b' };
type Tab = 'alerts' | 'strategies' | 'recent';
type Act = (path: string, method: string, body?: unknown, done?: string) => Promise<boolean>;
type AddMany = (rows: Combo[], chat: string, trade: boolean, sendFree: boolean) => Promise<void>;

const sideLabel = (side: string) => (side === 'BUY' ? 'CE' : side === 'SELL' ? 'PE' : 'CE / PE');
const SAMPLE_DONE = 'Sample messages sent. Check Telegram (they arrive about one a second).';
const num = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-IN', { maximumFractionDigits: 2 }));

/** India Index Strategies: every India index strategy, with Telegram alerts for setup, entry, TP1 and exit. */
/** `header`: shown first (the Forex | India switch when this screen is in the Strategy tab). */
export default function IndiaStrategiesScreen({ header }: { header?: ReactNode } = {}) {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [data, setData] = useState<AlertsOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('alerts');
  const [picked, setPicked] = useState('');
  const [groups, setGroups] = useState<TelegramChat[] | null>(null);
  const yearResults = useYearResults();
  const [sort, setSort] = useState<YearSort>('default');

  // The user's Telegram groups, synced under Telegram auto trade. Without a connected Telegram the list is empty.
  useEffect(() => {
    if (!token) return;
    apiFetch<TelegramChat[]>('/telegram-group-signals/groups', { token, skipLoader: true })
      .then((rows) => setGroups(Array.isArray(rows) ? rows.map(({ chatId, title }) => ({ chatId: String(chatId), title })) : []))
      .catch(() => setGroups([]));
  }, [token]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await alertsFetch<AlertsOverview>('', token));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load India Index Strategies.');
    }
  }, [token]);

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

  const act: Act = async (path, method, body, done) => {
    if (!token) return false;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      await alertsFetch(path, token, method, body);
      await load();
      if (done) setNotice(done);
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Request failed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  /**
   * One alert per ticked index, and with `trade` the same strategy in India auto trade (paper, switched off until the
   * user starts it). Shows what was added and why anything was not.
   */
  const addMany: AddMany = async (rows, chat, trade, sendFree) => {
    if (!token) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const alerts = await addForEach(
        rows, (row) => alertsFetch('settings', token, 'POST', { ...rowBody(row), sendFree, ...(chat ? { telegramChatId: chat } : {}) }), 'Alerts',
      );
      const trades = trade
        ? await addForEach(rows, (row) => indiaFetch('deployments', token, 'POST', rowBody(row)), 'Auto trade')
        : { added: [], notice: '', error: '' };
      await load();
      if (trades.notice) trades.notice += ' It is in paper mode and off until you press Start on India auto trade.';
      const result = joinResults(alerts, trades, { notice: raisedNote(rows), error: '' });
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  };

  /** One change on many strategies at once. */
  async function changeAll<T>(rows: T[], nameOf: (row: T) => string, send: (row: T) => Promise<unknown>, done: string) {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const result = await changeEach(rows, nameOf, send, done);
      await load();
      setNotice(result.notice);
      setActionError(result.error);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const on = data?.settings.filter((row) => row.enabled).length ?? 0;
  const alertName = (row: AlertSetting) => `${row.strategyName} ${row.underlying}`;
  const setAlerts = (enabled: boolean) => void changeAll(
    data?.settings.filter((row) => row.enabled !== enabled) ?? [], alertName, (row) => alertsFetch(`settings/${row.id}`, token!, 'PATCH', { enabled }), enabled ? 'Alerts on' : 'Alerts off',
  );
  const setFree = (sendFree: boolean) => void changeAll(
    data?.settings.filter((row) => (row.sendFree !== false) !== sendFree) ?? [], alertName, (row) => alertsFetch(`settings/${row.id}`, token!, 'PATCH', { sendFree }), sendFree ? 'Free group on' : 'Free group off',
  );
  const live = data?.signals.filter((s) => s.status === 'WAITING' || s.status === 'OPEN').length ?? 0;
  const chatSet = Boolean(data?.channel.telegramChatId);

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      {header}
      {loadError ? <Text style={styles.loss}>{loadError}{data ? ' Showing the last known data.' : ''}</Text> : null}
      {actionError ? <Text style={styles.loss} accessibilityLiveRegion="polite">{actionError}</Text> : null}
      {notice ? <Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text> : null}
      {!data && !loadError ? <ActivityIndicator style={styles.spinner} /> : null}

      {data ? (
        <>
          {!data.planAllowed ? (
            <View style={styles.upsell}>
              <Text style={styles.cardTitle}>India strategy alerts are not in your plan</Text>
              <Text style={styles.muted}>You can look at the strategies. To receive alerts, upgrade your plan.</Text>
              <PrimaryButton
                label="See plans"
                onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: 'india_candlestick' } })}
              />
            </View>
          ) : null}

          <View style={styles.bar}>
            <Text style={styles.barTitle}>India Index Strategies</Text>
            <View style={styles.pills}>
              <Badge label="Alerts only" tone="warn" />
              <Badge label={data.upstoxConfigured ? '● Market data on' : '● Market data off'} tone={data.upstoxConfigured ? 'good' : 'bad'} />
              <TelegramOnly><Badge label={chatSet ? 'Telegram set' : 'No Telegram chat'} tone={chatSet ? 'good' : 'bad'} /></TelegramOnly>
            </View>
            <View style={styles.barStats}>
              <BarStat label="Alerts on" value={`${on}`} />
              <BarStat label="Waiting · open" value={`${live}`} />
              <BarStat label="Strategies" value={`${data.options.strategies.length}`} />
            </View>
          </View>

          <View style={styles.tabs} accessibilityRole="tablist">
            {([
              ['alerts', 'My alerts', data.settings.length],
              ['strategies', 'Strategies', data.options.strategies.length],
              ['recent', 'Recent', data.signals.length],
            ] as [Tab, string, number][]).map(([id, label, count]) => (
              <Pressable
                key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
                style={[styles.tab, tab === id && styles.tabOn]} onPress={() => setTab(id)}
              >
                <Text style={[styles.tabText, tab === id && styles.tabTextOn]} numberOfLines={1}>{label}{count ? ` ${count}` : ''}</Text>
              </Pressable>
            ))}
          </View>

          {tab === 'alerts' ? (
            <>
              <TelegramOnly><TelegramCard data={data} busy={busy} act={act} groups={groups} /></TelegramOnly>
              <IndiaDailyReport data={data} />
              <SectionTitle title="My alerts" count={data.settings.length} />
              {data.settings.length === 0 ? <EmptyBox>No alert yet. Add one below.</EmptyBox> : null}
              {data.settings.length > 1 ? (
                <>
                  <BulkLine
                    label="Alerts" on={on} total={data.settings.length} startable={data.planAllowed ? undefined : 0} busy={busy} onSet={setAlerts}
                    confirmOff="No new alert is found until you switch them on again, and setups that still wait for their entry are cancelled. Open alerts are followed to their exit."
                  />
                  {data.channel.freeChatId ? (
                    <TelegramOnly>
                      <BulkLine
                        label="Free group" note="for trades entered from now on" on={data.settings.filter((row) => row.sendFree !== false).length}
                        total={data.settings.length} busy={busy} onSet={setFree}
                      />
                    </TelegramOnly>
                  ) : null}
                </>
              ) : null}
              {data.settings.map((row) => <AlertRow key={row.id} row={row} data={data} busy={busy} act={act} groups={groups ?? []} />)}
              <SectionTitle title="Add an alert" />
              <AddAlert key={picked} data={data} busy={busy} addMany={addMany} initial={picked} groups={groups ?? []} />
            </>
          ) : null}

          {tab === 'strategies' && yearResults ? <YearSortChips value={sort} onChange={setSort} /> : null}
          {tab === 'strategies' && yearResults ? <Text style={styles.quiet}>{YEAR_NOTES.INR}</Text> : null}
          {tab === 'strategies' ? sortByYear(data.options.strategies, yearResults, 'INR', sort).map((s) => (
            <StrategyCard
              key={s.id} strategy={s} count={data.settings.filter((row) => row.strategyId === s.id).length}
              onAdd={() => { setPicked(s.id); setTab('alerts'); }}
              sampleBlocked={busy || !data.channel.telegramChatId || !data.telegramConfigured}
              onSample={() => void act('test', 'POST', { strategyId: s.id }, SAMPLE_DONE)} yearResults={yearResults}
            />
          )) : null}

          {tab === 'recent' ? (
            <>
              {data.signals.length === 0 ? <EmptyBox>No alert sent yet.</EmptyBox> : null}
              {data.signals.map((s) => {
                const status = signalStatus(s);
                const ce = (s.optionType ?? (s.side === 'BUY' ? 'CE' : 'PE')) === 'CE';
                return (
                  <View key={s.id} style={styles.card}>
                    <View style={styles.row}>
                      <View style={styles.inline}>
                        <IndexChip underlying={s.underlying} />
                        <Text style={[styles.chipOpt, ce ? styles.chipCe : styles.chipPe]}>{s.strike ? `${s.strike} ` : 'ATM '}{ce ? 'CE' : 'PE'}</Text>
                      </View>
                      <Badge label={status.label} tone={status.tone} />
                    </View>
                    <Text style={styles.muted}>
                      Entry {num(s.spotEntry)} · SL {num(s.spotStop)}{s.spotTarget1 === undefined ? '' : ` · TP1 ${num(s.spotTarget1)}`} · {s.spotTarget === undefined ? 'own exits' : `Target ${num(s.spotTarget)}`}
                    </Text>
                    <View style={styles.row}>
                      <Text style={styles.quiet}>{s.strategyName} · {s.timeframe}m · {istTime(s.createdAt)}</Text>
                      {s.points === undefined ? null : (
                        <Text style={[styles.num, s.points > 0 ? styles.profit : s.points < 0 ? styles.loss : null]}>{pointsText(s.points)}</Text>
                      )}
                    </View>
                    {s.premiumEntry === undefined ? null : (
                      <Text style={styles.quiet}>
                        Premium ₹{s.premiumEntry}{s.premiumExit === undefined ? '' : ` → ₹${s.premiumExit}`}
                        {s.optionPoints === undefined ? '' : ` · ${pointsText(s.optionPoints)}`}
                      </Text>
                    )}
                    {s.premiumHigh === undefined ? null : (
                      <Text style={[styles.quiet, { color: '#e7b66c' }]}>
                        🚀 High ₹{s.premiumHigh} · {pointsText(s.highPoints ?? 0)}{s.highPnl === undefined ? '' : ` · ₹${s.highPnl.toLocaleString('en-IN')} / lot`}
                      </Text>
                    )}
                  </View>
                );
              })}
              {data.signals.length ? <Hint>Last 50 alerts. Points are index points; with TP1, half counts at TP1. High = best option price after the entry.</Hint> : null}
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

function IndexChip({ underlying }: { underlying: string }) {
  const styles = useThemedStyles(createStyles);
  const color = INDEX_COLORS[underlying] ?? '#7fb4ff';
  return <Text style={[styles.chipIx, { color, backgroundColor: alpha(color, 0.15) }]}>{underlying}</Text>;
}

function BarStat({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.barStat}>
      <Text style={styles.barLabel}>{label}</Text>
      <Text style={styles.barValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function TelegramCard({ data, busy, act, groups }: { data: AlertsOverview; busy: boolean; act: Act; groups: TelegramChat[] | null }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [chat, setChat] = useState(data.channel.telegramChatId);
  const [freeChat, setFreeChat] = useState(data.channel.freeChatId ?? '');
  const [link, setLink] = useState(data.channel.premiumLink ?? '');
  const save = () => act('channel', 'PUT', { telegramChatId: chat.trim(), freeChatId: freeChat.trim(), premiumLink: link.trim() }, 'Telegram groups saved.');
  return (
    <Card>
      <Text style={styles.cardTitle}>Telegram</Text>
      {!data.telegramConfigured ? <Text style={styles.loss}>Telegram is not set up on the server yet. Alerts cannot be sent.</Text> : null}
      <Text style={styles.muted}>Default group</Text>
      <ChatPicker value={chat} onChange={setChat} groups={groups ?? []} emptyLabel="Select a group…" label="Default Telegram group" />
      <Text style={styles.quiet}>
        {groups && groups.length === 0
          ? 'No groups found. Connect Telegram and tap Sync groups under Telegram auto trade, or enter a chat ID.'
          : 'The bot must be a member of the group. Each alert can use another group.'}
      </Text>
      <Text style={styles.muted}>Free group (entry only)</Text>
      <ChatPicker value={freeChat} onChange={setFreeChat} groups={groups ?? []} emptyLabel="No free group" label="Free Telegram group" />
      <Text style={styles.quiet}>Gets only the entry, without SL or targets, once the premium is ₹5 above it. Then “₹125 ++” replies every ₹5 until the target.</Text>
      <Text style={styles.muted}>Premium group link</Text>
      <TextInput
        style={styles.input} value={link} onChangeText={setLink} placeholder="https://t.me/+…" placeholderTextColor={colors.quiet}
        autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={200} accessibilityLabel="Premium group join link"
      />
      <Text style={styles.quiet}>Shown in the free group as “Join premium”.</Text>
      <View style={styles.actions}>
        <PrimaryButton fill label="Save" disabled={busy} onPress={() => void save()} />
        <PrimaryButton
          fill label="Send test" variant="ghost" disabled={busy || !chat.trim() || !data.telegramConfigured}
          onPress={() => void act('test', 'POST', { telegramChatId: chat.trim() }, 'Test message sent. Check Telegram.')}
        />
      </View>
    </Card>
  );
}

function AlertRow({ row, data, busy, act, groups }: {
  row: AlertSetting; data: AlertsOverview; busy: boolean; act: Act; groups: TelegramChat[];
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const chatName = (id: string) => groups.find((g) => g.chatId === id)?.title ?? id;
  const [editChat, setEditChat] = useState(false);
  const [chat, setChat] = useState(row.telegramChatId);
  const rate = row.stats.closed ? Math.round((100 * row.stats.wins) / row.stats.closed) : 0;
  const blocked = !row.enabled && !data.planAllowed;
  const sampleOff = busy || !data.telegramConfigured || !(row.telegramChatId || data.channel.telegramChatId);
  return (
    <View style={[styles.card, row.enabled && styles.cardOn]}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} numberOfLines={1}>{row.strategyName}</Text>
          <View style={styles.inline}>
            <IndexChip underlying={row.underlying} />
            <Text style={styles.muted}>{row.timeframe}m · {row.lots ?? 1} lot{(row.lots ?? 1) === 1 ? '' : 's'} · SL buffer {row.slBufferPoints}</Text>
          </View>
        </View>
        <Switch
          accessibilityLabel={`${row.enabled ? 'Switch off' : 'Switch on'} ${row.strategyName}`}
          value={row.enabled} disabled={busy || blocked}
          onValueChange={(enabled) => void act(`settings/${row.id}`, 'PATCH', { enabled })}
          trackColor={{ true: colors.accentDim, false: colors.line }}
          thumbColor={row.enabled ? colors.accent : colors.muted}
        />
      </View>
      <View style={styles.row}>
        <Text style={styles.muted}>
          Points <Text style={[styles.num, row.stats.points > 0 ? styles.profit : row.stats.points < 0 ? styles.loss : null]}>{pointsText(row.stats.points)}</Text>
          {'   '}Closed <Text style={styles.num}>{row.stats.closed}{row.stats.closed ? ` · ${rate}%` : ''}</Text>
        </Text>
        <View style={styles.rowActions}>
          <TelegramOnly>
            <Pressable
              accessibilityRole="button" accessibilityLabel={`Send sample messages of ${row.strategyName}`}
              disabled={sampleOff}
              onPress={() => void act('test', 'POST', {
                strategyId: row.strategyId, underlying: row.underlying, timeframe: row.timeframe,
                ...(row.telegramChatId ? { telegramChatId: row.telegramChatId } : {}),
              }, SAMPLE_DONE)}
            >
              <Text style={[styles.link, sampleOff && styles.disabled]}>Sample</Text>
            </Pressable>
          </TelegramOnly>
          <Pressable
            accessibilityRole="button" accessibilityLabel={`Remove ${row.strategyName}`} disabled={busy}
            onPress={() => void act(`settings/${row.id}`, 'DELETE')}
          >
            <Text style={styles.remove}>Remove</Text>
          </Pressable>
        </View>
      </View>
      <TelegramOnly>
        <Pressable accessibilityRole="button" onPress={() => setEditChat(!editChat)}>
          <Text style={styles.link}>{row.telegramChatId ? chatName(row.telegramChatId) : 'Default group'} · change</Text>
        </Pressable>
        {data.channel.freeChatId ? (
          <View style={styles.row}>
            <Text style={styles.muted}>Entries to the free group</Text>
            <Switch
              accessibilityLabel={`Send entries of ${row.strategyName} to the free group`}
              value={row.sendFree !== false} disabled={busy}
              onValueChange={(sendFree) => void act(`settings/${row.id}`, 'PATCH', { sendFree })}
              trackColor={{ true: colors.accentDim, false: colors.line }}
              thumbColor={row.sendFree !== false ? colors.accent : colors.muted}
            />
          </View>
        ) : null}
        {editChat ? (
          <View style={styles.field}>
            <ChatPicker value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label="Telegram group for this alert" />
            <PrimaryButton
              label="Save" disabled={busy}
              onPress={() => void act(`settings/${row.id}`, 'PATCH', { telegramChatId: chat.trim() }, 'Chat saved.').then((ok) => ok && setEditChat(false))}
            />
          </View>
        ) : null}
      </TelegramOnly>
      {row.lastError ? <Text style={styles.loss}>{row.lastError}</Text> : null}
    </View>
  );
}

function AddAlert({ data, busy, addMany, initial, groups }: {
  data: AlertsOverview; busy: boolean; addMany: AddMany; initial: string; groups: TelegramChat[];
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { strategies, underlyings } = data.options;
  const allTimeframes = [...new Set(strategies.flatMap((s) => s.timeframes))].sort((a, b) => a - b);
  const [picked, setPicked] = useState(() => initialStrategies(strategies, allTimeframes, initial));
  const [picks, setPicks] = useState(() => initialPicks(underlyings));
  const [chat, setChat] = useState('');
  const [trade, setTrade] = useState(false);
  const [sendFree, setSendFree] = useState(true);

  return (
    <Card>
      <IndiaStrategyPicker strategies={strategies} timeframes={allTimeframes} value={picked} onChange={setPicked} />
      <IndiaIndexPicker underlyings={underlyings} value={picks} onChange={setPicks} withLots {...pickerNotes(strategies, picked)} />
      <TelegramOnly>
        <View style={styles.field}>
          <Text style={styles.muted}>Telegram group</Text>
          <ChatPicker value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label="Telegram group for this alert" />
        </View>
        {data.channel.freeChatId ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.text}>Also send entries to the free group</Text>
              <Text style={styles.quiet}>Entry only, without SL or targets, once the premium is ₹5 above it; then “₹125 ++” every ₹5 until the target.</Text>
            </View>
            <Switch
              accessibilityLabel="Also send entries to the free group" value={sendFree} onValueChange={setSendFree}
              trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={sendFree ? colors.accent : colors.muted}
            />
          </View>
        ) : null}
      </TelegramOnly>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.text}>Also add to India auto trade</Text>
          <Text style={styles.quiet}>Same strategies, indices, lots and SL buffer. Paper mode and off until you press Start there.</Text>
        </View>
        <Switch
          accessibilityLabel="Also add to India auto trade" value={trade} onValueChange={setTrade}
          trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={trade ? colors.accent : colors.muted}
        />
      </View>
      <PrimaryButton
        label={trade ? 'Add alerts + auto trade' : 'Add alerts'}
        disabled={busy || !data.planAllowed || !picksValid(picked, underlyings, picks)}
        onPress={() => void addMany(combos(strategies, picked, underlyings, picks), chat.trim(), trade, sendFree)}
      />
      {!data.planAllowed ? <Text style={styles.quiet}>Needs a plan with India strategy alerts.</Text> : null}
    </Card>
  );
}

function StrategyCard({ strategy, count, onAdd, onSample, sampleBlocked, yearResults }: {
  strategy: AlertStrategy; count: number; onAdd: () => void; onSample: () => void; sampleBlocked: boolean; yearResults: YearResult[] | null;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.card, count > 0 && styles.cardOn]}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>
          {strategy.name}{strategy.code ? <Text style={styles.code}> #{strategy.code}</Text> : null}
        </Text>
        <Badge label={sideLabel(strategy.side)} tone={strategy.side === 'BUY' ? 'good' : strategy.side === 'SELL' ? 'bad' : 'warn'} />
      </View>
      <Text style={styles.text}>{strategy.summary || 'Index setup, traded with the ATM option.'}</Text>
      <Text style={styles.quiet}>
        {strategy.timeframes.map((t) => `${t}m`).join(' · ')} · SL buffer {strategy.defaultSlBuffer}
        {strategy.expiryDayOnly.length ? ` · ${strategy.expiryDayOnly.join(', ')}: expiry day` : ''}
      </Text>
      <YearResultBox results={yearResults} strategyId={strategy.id} currency="INR" />
      <View style={styles.row}>
        <Text style={styles.muted}>{count ? `${count} alert${count === 1 ? '' : 's'} set` : 'No alert yet'}</Text>
        <View style={styles.rowActions}>
          <TelegramOnly>
            <Pressable
              accessibilityRole="button" accessibilityLabel={`Send sample messages of ${strategy.name}`}
              accessibilityHint={sampleBlocked ? 'Save a default Telegram group first' : undefined}
              style={[styles.smallBtn, sampleBlocked && styles.disabled]} disabled={sampleBlocked} onPress={onSample}
            >
              <Text style={styles.smallBtnText}>Send sample</Text>
            </Pressable>
          </TelegramOnly>
          <Pressable accessibilityRole="button" style={styles.smallBtn} onPress={onAdd}>
            <Text style={styles.smallBtnText}>Add alert</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Chips<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value} accessibilityRole="button" accessibilityState={{ selected }}
              style={[styles.chip, selected && styles.chipOn]} onPress={() => onChange(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    spinner: { marginVertical: 16 },
    bar: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    barTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
    barStats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
    barStat: { width: '33.33%', gap: 1 },
    barLabel: { color: colors.quiet, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
    barValue: { color: colors.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    tab: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 9, paddingHorizontal: 4 },
    tabOn: { backgroundColor: colors.accentDim },
    tabText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    tabTextOn: { color: colors.accent },
    upsell: { gap: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: alpha('#e7b66c', 0.45), backgroundColor: alpha('#e7b66c', 0.08) },
    card: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    cardOn: { borderColor: alpha(colors.accent, 0.5) },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    flex: { flex: 1, gap: 4 },
    actions: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
    chipIx: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
    chipOpt: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
    chipCe: { color: colors.accent, backgroundColor: alpha(colors.accent, 0.15) },
    chipPe: { color: colors.danger, backgroundColor: alpha(colors.danger, 0.15) },
    text: { color: colors.text, fontSize: 13, lineHeight: 19 },
    muted: { color: colors.muted, fontSize: 12 },
    quiet: { color: colors.quiet, fontSize: 11, lineHeight: 16 },
    num: { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
    profit: { color: colors.accent },
    loss: { color: colors.danger },
    notice: { color: colors.accent, fontSize: 13 },
    link: { color: colors.accent, fontSize: 12, fontWeight: '600' },
    remove: { color: colors.danger, fontSize: 12, fontWeight: '600' },
    smallBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.line },
    smallBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    code: { color: colors.accent, fontWeight: '700' },
    disabled: { opacity: 0.45 },
    field: { gap: 6 },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
    pickerWrap: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.bg, overflow: 'hidden' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 20 },
    chipOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    chipText: { color: colors.muted, fontSize: 13 },
    chipTextOn: { color: colors.accent, fontWeight: '600' },
  });
}
