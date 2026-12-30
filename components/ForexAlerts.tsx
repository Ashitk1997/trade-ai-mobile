import { Picker } from '@react-native-picker/picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { IndiaDailyReport } from '@/components/IndiaDailyReport';
import { alpha, Badge, EmptyBox } from '@/components/IndiaUi';
import { ChatPicker, type TelegramChat } from '@/components/TelegramChatPicker';
import { SlTrailField } from '@/components/SlTrailField';
import { TelegramOnly } from '@/components/TelegramOnly';
import { Card, Hint, PrimaryButton } from '@/components/ui';
import { YearResultBox } from '@/components/YearResult';
import type { YearResult } from '@/lib/year-results';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import {
  forexAlertsFetch, forexSignalStatus, freeStepText, pipsText, timeframeLabel, type ForexAlertSetting, type ForexAlertSignal,
  type ForexAlertsOverview, type ForexCombo, type ForexDailyReport, type ForexStrategy,
} from '@/lib/forex-alerts';
import { istTime } from '@/lib/india-auto-trade';
import { useOwnerAccess } from '@/lib/owner-access';

const REFRESH_MS = 10_000;
export const SAMPLE_DONE = 'Sample messages sent. Check Telegram (they arrive about one a second).';
export type Act = (path: string, method: string, body?: unknown, done?: string) => Promise<boolean>;
export type AddMany = (rows: ForexCombo[], skipped: string[], extra: Record<string, unknown>, candleExtra?: Record<string, unknown>) => Promise<void>;

const price = (value?: number) => (value === undefined ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 5 }));
export const kindText = (kind: ForexStrategy['kind']) => (kind === 'candlestick' ? 'Candlestick' : 'Engine');
export const sideText = (side: string) => (side === 'BOTH' ? 'Buy / Sell' : side === 'BUY' ? 'Buy' : 'Sell');
export const sideTone = (side: string) => (side === 'BUY' ? 'good' : side === 'SELL' ? 'bad' : 'warn') as 'good' | 'bad' | 'warn';

/** The forex alerts overview, polled every 10 s while the screen is shown, and the user's Telegram groups. */
export function useForexAlerts(token: string | null | undefined) {
  const [data, setData] = useState<ForexAlertsOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<TelegramChat[] | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch<TelegramChat[]>('/telegram-group-signals/groups', { token, skipLoader: true })
      .then((rows) => setGroups(Array.isArray(rows) ? rows.map(({ chatId, title }) => ({ chatId: String(chatId), title })) : []))
      .catch(() => setGroups([]));
  }, [token]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await forexAlertsFetch<ForexAlertsOverview>('', token));
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load Forex Strategies.');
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
      await forexAlertsFetch(path, token, method, body);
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

  /** One alert per strategy and symbol; MT5 settings only on candlestick rows. Shows what was added and what not. */
  const addMany: AddMany = async (rows, skipped, extra, candleExtra) => {
    if (!token) return;
    setActionError('');
    setNotice('');
    if (rows.length === 0) {
      setActionError(skipped.length ? `Nothing added: ${skipped.join('; ')}.` : 'Tick at least one strategy and one symbol.');
      return;
    }
    setBusy(true);
    const added: string[] = [];
    const failed: string[] = [];
    try {
      for (const row of rows) {
        try {
          await forexAlertsFetch('settings', token, 'POST', {
            strategyId: row.strategyId, symbol: row.symbol, timeframe: row.timeframe, ...extra, ...(row.candle ? candleExtra : {}),
          });
          added.push(`${row.name} ${row.symbol} ${timeframeLabel(row.timeframe)}`);
        } catch (error) {
          failed.push(`${row.name} ${row.symbol}: ${error instanceof Error ? error.message : 'failed'}`);
        }
      }
      await load();
      if (added.length) setNotice(`Added ${added.length} alert${added.length === 1 ? '' : 's'}: ${added.join(', ')}. Alerts start from the next candle.`);
      setActionError([...failed, ...skipped.map((one) => `Skipped ${one}`)].join(' · '));
    } finally {
      setBusy(false);
    }
  };

  return { data, load, loadError, actionError, notice, busy, groups, act, addMany };
}

export function ForexUpsell({ data }: { data: ForexAlertsOverview }) {
  const styles = useThemedStyles(createStyles);
  if (data.planAllowed) return null;
  return (
    <View style={styles.upsell}>
      <Text style={styles.cardTitle}>Forex strategy alerts are not in your plan</Text>
      <Text style={styles.muted}>You can look at the strategies. To receive alerts, upgrade your plan.</Text>
      <PrimaryButton label="See plans" onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: 'candlestick' } })} />
    </View>
  );
}

export function ForexTelegramCard({ data, busy, act, groups }: { data: ForexAlertsOverview; busy: boolean; act: Act; groups: TelegramChat[] | null }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [chat, setChat] = useState(data.channel.telegramChatId);
  const [freeChat, setFreeChat] = useState(data.channel.freeChatId);
  const [link, setLink] = useState(data.channel.premiumLink);
  const save = () => act('channel', 'PUT', { telegramChatId: chat.trim(), freeChatId: freeChat.trim(), premiumLink: link.trim() }, 'Telegram groups saved.');
  return (
    <Card>
      <Text style={styles.cardTitle}>Telegram</Text>
      {!data.telegramConfigured ? <Text style={styles.loss}>Telegram is not set up on the server yet. Alerts cannot be sent.</Text> : null}
      <Text style={styles.muted}>Default (paid) group</Text>
      <ChatPicker value={chat} onChange={setChat} groups={groups ?? []} emptyLabel="Select a group…" label="Default Telegram group" />
      <Text style={styles.quiet}>
        {groups && groups.length === 0
          ? 'No groups found. Connect Telegram and tap Sync groups under Telegram auto trade, or enter a chat ID.'
          : 'Gets the full signal: entry, SL, TP1, TP2 and every update. The bot must be in the group.'}
      </Text>
      <Text style={styles.muted}>Free group (entry only)</Text>
      <ChatPicker value={freeChat} onChange={setFreeChat} groups={groups ?? []} emptyLabel="No free group" label="Free Telegram group" />
      <Text style={styles.quiet}>
        Gets only the entry, without SL or targets, once price is $2 (gold) or 10 pips (pairs) past it; then a “++” reply at every further step until TP2.
      </Text>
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

export function ForexReport({ data }: { data: ForexAlertsOverview }) {
  const { telegram } = useOwnerAccess();
  return (
    <IndiaDailyReport
      data={data} note={`Pips picture of the alerts.${telegram ? ' Sent to the default group at 11:30 PM IST, Monday to Friday.' : ''}`}
      fetchReport={(day, token) => forexAlertsFetch<ForexDailyReport>(`report/${day}`, token)}
    />
  );
}

export function ForexAlertRow({ row, data, busy, act, groups }: {
  row: ForexAlertSetting; data: ForexAlertsOverview; busy: boolean; act: Act; groups: TelegramChat[];
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const chatName = (id: string) => groups.find((g) => g.chatId === id)?.title ?? id;
  const [editChat, setEditChat] = useState(false);
  const [chat, setChat] = useState(row.telegramChatId);
  const code = data.options.strategies.find((s) => s.id === row.strategyId)?.code;
  const rate = row.stats.closed ? Math.round((100 * row.stats.wins) / row.stats.closed) : 0;
  const blocked = !row.enabled && !data.planAllowed;
  const sampleOff = busy || !data.telegramConfigured || !(row.telegramChatId || data.channel.telegramChatId);
  return (
    <View style={[styles.card, row.enabled && styles.cardOn]}>
      <View style={styles.row}>
        <Pressable style={styles.flex} accessibilityRole="link" onPress={() => router.push(`/(menu)/forex-strategy?id=${encodeURIComponent(row.strategyId)}`)}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {row.strategyName}{code ? <Text style={styles.code}> #{code}</Text> : null}
          </Text>
          <View style={styles.inline}>
            <Text style={styles.chipSym}>{row.symbol}</Text>
            <Text style={styles.muted}>{timeframeLabel(row.timeframe)}</Text>
            {row.mt5AutoTrade ? <Badge label={`MT5 · ${row.lots} lot`} tone="good" /> : null}
          </View>
        </Pressable>
        <Switch
          accessibilityLabel={`${row.enabled ? 'Switch off' : 'Switch on'} ${row.strategyName} ${row.symbol}`}
          value={row.enabled} disabled={busy || blocked}
          onValueChange={(enabled) => void act(`settings/${row.id}`, 'PATCH', { enabled })}
          trackColor={{ true: colors.accentDim, false: colors.line }}
          thumbColor={row.enabled ? colors.accent : colors.muted}
        />
      </View>
      {row.mt5AutoTrade ? (
        <SlTrailField
          value={Boolean(row.slTrail)} onChange={(next) => { if (!busy) void act(`settings/${row.id}`, 'PATCH', { slTrail: next }); }}
          minLot="0.01 lot" note="Only for the MT5 order; TP1 is halfway to the target."
        />
      ) : null}
      <View style={styles.row}>
        <Text style={styles.muted}>
          Pips <Text style={[styles.num, row.stats.pips > 0 ? styles.profit : row.stats.pips < 0 ? styles.loss : null]}>{pipsText(row.stats.pips)}</Text>
          {'   '}Closed <Text style={styles.num}>{row.stats.closed}{row.stats.closed ? ` · ${rate}%` : ''}</Text>
        </Text>
        <View style={styles.rowActions}>
          <TelegramOnly>
            <Pressable
              accessibilityRole="button" accessibilityLabel={`Send sample messages of ${row.strategyName}`} disabled={sampleOff}
              onPress={() => void act('test', 'POST', {
                strategyId: row.strategyId, symbol: row.symbol, timeframe: row.timeframe,
                ...(row.telegramChatId ? { telegramChatId: row.telegramChatId } : {}),
              }, SAMPLE_DONE)}
            >
              <Text style={[styles.link, sampleOff && styles.disabled]}>Sample</Text>
            </Pressable>
          </TelegramOnly>
          <Pressable
            accessibilityRole="button" accessibilityLabel={`Remove ${row.strategyName} ${row.symbol}`} disabled={busy}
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
              value={row.sendFree} disabled={busy}
              onValueChange={(sendFree) => void act(`settings/${row.id}`, 'PATCH', { sendFree })}
              trackColor={{ true: colors.accentDim, false: colors.line }}
              thumbColor={row.sendFree ? colors.accent : colors.muted}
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

/**
 * Strategies (each with its timeframe) × symbols in one go. A strategy not made for a symbol is skipped for it. MT5
 * auto trade is offered for candlestick patterns; the engines trade from Auto trade.
 */
export function ForexAddAlert({ data, busy, addMany, groups, initial, only }: {
  data: ForexAlertsOverview; busy: boolean; addMany: AddMany; groups: TelegramChat[]; initial?: string; only?: ForexStrategy;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const strategies = only ? [only] : data.options.strategies;
  const first = only ?? strategies.find((s) => s.id === initial) ?? strategies[0];
  const [chosen, setChosen] = useState<string[]>(() => (first ? [first.id] : []));
  const [frames, setFrames] = useState<Record<string, number>>({});
  const [symbols, setSymbols] = useState<string[]>(() => [first?.symbols[0] ?? data.options.symbols[0]]);
  const [query, setQuery] = useState('');
  const [chat, setChat] = useState('');
  const [sendFree, setSendFree] = useState(true);
  const [trade, setTrade] = useState(false);
  const [accountId, setAccountId] = useState(data.accounts[0]?.id ?? '');
  const [lots, setLots] = useState('0.01');
  const [slTrail, setSlTrail] = useState(false);

  const picked = strategies.filter((s) => chosen.includes(s.id));
  const anyCandle = picked.some((s) => s.kind === 'candlestick');
  const frameOf = (s: ForexStrategy) => frames[s.id] ?? s.timeframes[0];
  const text = query.trim().toLowerCase();
  const listed = text ? strategies.filter((s) => chosen.includes(s.id) || s.name.toLowerCase().includes(text) || s.code.toLowerCase().includes(text)) : strategies;
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((one) => one !== id) : [...list, id]);

  function add() {
    const rows: ForexCombo[] = [];
    const skipped: string[] = [];
    for (const s of picked) {
      for (const symbol of symbols) {
        if (s.symbols.includes(symbol)) rows.push({ strategyId: s.id, name: s.name, symbol, timeframe: frameOf(s), candle: s.kind === 'candlestick' });
        else skipped.push(`${s.name} on ${symbol} (${s.symbols.join(', ')} only)`);
      }
    }
    const withTrade = trade && anyCandle;
    if (withTrade && !accountId) return void addMany([], ['MT5 auto trade needs an MT5 account'], {});
    void addMany(rows, skipped, { sendFree, ...(chat.trim() ? { telegramChatId: chat.trim() } : {}) },
      withTrade ? { mt5AutoTrade: true, accountId, lots: Number(lots) || 0.01, ...(slTrail ? { slTrail: true } : {}) } : undefined);
  }

  return (
    <Card>
      {only ? null : (
        <TextInput
          style={styles.input} value={query} onChangeText={setQuery} placeholder="Find a strategy" placeholderTextColor={colors.quiet}
          autoCapitalize="none" autoCorrect={false} accessibilityLabel="Find a strategy"
        />
      )}
      <Text style={styles.muted}>Strategies{chosen.length ? ` · ${chosen.length} selected` : ''}</Text>
      <View style={styles.list}>
        {listed.map((s) => {
          const on = chosen.includes(s.id);
          return (
            <View key={s.id} style={[styles.pick, on && styles.pickOn]}>
              <Pressable
                style={styles.flex} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: Boolean(only) }}
                disabled={Boolean(only)} onPress={() => setChosen((list) => toggle(list, s.id))}
              >
                <Text style={styles.text}>{on ? '☑' : '☐'} {s.name} <Text style={styles.code}>#{s.code}</Text></Text>
                <Text style={styles.quiet}>{kindText(s.kind)}{s.symbols.length === 1 ? ` · ${s.symbols[0]} only` : ''}</Text>
              </Pressable>
              {on ? (
                <View style={styles.frames}>
                  {s.timeframes.map((t) => (
                    <Pressable
                      key={t} accessibilityRole="button" accessibilityState={{ selected: frameOf(s) === t }}
                      style={[styles.frame, frameOf(s) === t && styles.chipOn]} onPress={() => setFrames((all) => ({ ...all, [s.id]: t }))}
                    >
                      <Text style={[styles.chipText, frameOf(s) === t && styles.chipTextOn]}>{timeframeLabel(t)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text style={styles.muted}>Symbols{symbols.length ? ` · ${symbols.length} selected` : ''}</Text>
      <View style={styles.chips}>
        {data.options.symbols.map((symbol) => {
          const on = symbols.includes(symbol);
          const usable = picked.some((s) => s.symbols.includes(symbol));
          return (
            <Pressable
              key={symbol} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={[styles.chip, on && styles.chipOn, !usable && styles.disabled]} onPress={() => setSymbols((list) => toggle(list, symbol))}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{symbol}</Text>
            </Pressable>
          );
        })}
      </View>
      <TelegramOnly>
        <View style={styles.field}>
          <Text style={styles.muted}>Telegram group</Text>
          <ChatPicker value={chat} onChange={setChat} groups={groups} emptyLabel="Default group" label="Telegram group for these alerts" />
        </View>
        {data.channel.freeChatId ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.text}>Also send entries to the free group</Text>
              <Text style={styles.quiet}>
                Entry only, once price is {symbols.length === 1 ? freeStepText(symbols[0]) : '$2 (gold) or 10 pips'} past it; then “++” at every further step until TP2.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Also send entries to the free group" value={sendFree} onValueChange={setSendFree}
              trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={sendFree ? colors.accent : colors.muted}
            />
          </View>
        ) : null}
      </TelegramOnly>
      {anyCandle ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text style={styles.text}>Also trade candlestick signals on MT5</Text>
            <Text style={styles.quiet}>The order is placed on your account when the entry triggers. Engines trade from the Auto trade page.</Text>
          </View>
          <Switch
            accessibilityLabel="Also trade candlestick signals on MT5" value={trade} onValueChange={setTrade}
            trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={trade ? colors.accent : colors.muted}
          />
        </View>
      ) : null}
      {anyCandle && trade ? (
        <>
          <View style={styles.field}>
            <Text style={styles.muted}>MT5 account</Text>
            {data.accounts.length === 0 ? <Text style={styles.loss}>No MT5 account. Connect one under Broker accounts.</Text> : (
              <View style={styles.pickerWrap}>
                <Picker accessibilityLabel="MT5 account" selectedValue={accountId} onValueChange={(v) => setAccountId(String(v))} dropdownIconColor={colors.accent} style={{ color: colors.text }}>
                  {data.accounts.map((account) => <Picker.Item key={account.id} label={account.label} value={account.id} />)}
                </Picker>
              </View>
            )}
          </View>
          <View style={styles.field}>
            <Text style={styles.muted}>Lots (only for the order; never shown in alerts)</Text>
            <TextInput style={styles.input} value={lots} onChangeText={setLots} keyboardType="decimal-pad" accessibilityLabel="Lots" />
          </View>
          <SlTrailField value={slTrail} onChange={setSlTrail} minLot="0.01 lot" note="TP1 is halfway to the target. Only for the order, not the alerts." />
        </>
      ) : null}
      <PrimaryButton
        label={trade && anyCandle ? 'Add alerts + MT5 trade' : 'Add alerts'}
        disabled={busy || !data.planAllowed || chosen.length === 0 || symbols.length === 0} onPress={add}
      />
      {!data.planAllowed ? <Text style={styles.quiet}>Needs a plan with forex strategy alerts.</Text> : null}
    </Card>
  );
}

export function ForexStrategyCard({ strategy, count, onAdd, onSample, sampleBlocked, yearResults }: {
  strategy: ForexStrategy; count: number; onAdd: () => void; onSample: () => void; sampleBlocked: boolean; yearResults: YearResult[] | null;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.card, count > 0 && styles.cardOn]}>
      <Pressable accessibilityRole="link" onPress={() => router.push(`/(menu)/forex-strategy?id=${encodeURIComponent(strategy.id)}`)} style={styles.flex}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>{strategy.name}<Text style={styles.code}> #{strategy.code}</Text></Text>
          <Badge label={kindText(strategy.kind)} tone={strategy.kind === 'candlestick' ? 'good' : 'neutral'} />
        </View>
        <Text style={styles.text} numberOfLines={3}>{strategy.summary || 'Forex strategy.'}</Text>
        <Text style={styles.quiet}>
          {sideText(strategy.side)} · {strategy.timeframes.map(timeframeLabel).join(' · ')} · {strategy.symbols.length === 1 ? `${strategy.symbols[0]} only` : `${strategy.symbols.length} symbols`}
        </Text>
      </Pressable>
      <YearResultBox results={yearResults} strategyId={strategy.id} currency="USD" />
      <View style={styles.row}>
        <Text style={styles.muted}>{count ? `${count} alert${count === 1 ? '' : 's'} set` : 'No alert yet'}</Text>
        <View style={styles.rowActions}>
          <TelegramOnly>
            <Pressable
              accessibilityRole="button" accessibilityLabel={`Send sample messages of ${strategy.name}`}
              accessibilityHint={sampleBlocked ? 'Save a default Telegram group first' : undefined}
              style={[styles.smallBtn, sampleBlocked && styles.disabled]} disabled={sampleBlocked} onPress={onSample}
            >
              <Text style={styles.smallBtnText}>Sample</Text>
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

export function ForexRecent({ signals }: { signals: ForexAlertSignal[] }) {
  const styles = useThemedStyles(createStyles);
  return (
    <>
      {signals.length === 0 ? <EmptyBox>No alert sent yet.</EmptyBox> : null}
      {signals.map((s) => {
        const status = forexSignalStatus(s);
        return (
          <View key={s.id} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.inline}>
                <Text style={styles.chipSym}>{s.symbol}</Text>
                <Text style={[styles.chipSide, s.side === 'BUY' ? styles.chipBuy : styles.chipSell]}>{s.side}</Text>
              </View>
              <Badge label={status.label} tone={status.tone} />
            </View>
            <Text style={styles.muted}>
              Entry {price(s.entry)} · SL {price(s.stop)}{s.target1 === undefined ? '' : ` · TP1 ${price(s.target1)}`} · TP2 {price(s.target)}
            </Text>
            {s.mt5Error ? <Text style={styles.loss}>MT5: {s.mt5Error}</Text> : null}
            <View style={styles.row}>
              <Text style={styles.quiet}>{s.strategyName} · {timeframeLabel(s.timeframe)} · {istTime(s.createdAt)}</Text>
              {s.pips === undefined ? null : (
                <Text style={[styles.num, s.pips > 0 ? styles.profit : s.pips < 0 ? styles.loss : null]}>{pipsText(s.pips)}</Text>
              )}
            </View>
            {s.priceHigh === undefined ? null : (
              <Text style={[styles.quiet, { color: '#e7b66c' }]}>🚀 High {price(s.priceHigh)} · {pipsText(s.highPips ?? 0)}</Text>
            )}
          </View>
        );
      })}
      {signals.length ? <Hint>Last 50 alerts. TP1 is a message only; trades close at TP2, SL or the Friday close.</Hint> : null}
    </>
  );
}

export function ForexMessages({ loadError, actionError, notice, hasData }: { loadError: string; actionError: string; notice: string; hasData: boolean }) {
  const styles = useThemedStyles(createStyles);
  return (
    <>
      {loadError ? <Text style={styles.loss}>{loadError}{hasData ? ' Showing the last known data.' : ''}</Text> : null}
      {actionError ? <Text style={styles.loss} accessibilityLiveRegion="polite">{actionError}</Text> : null}
      {notice ? <Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text> : null}
    </>
  );
}

export function createStyles(colors: ThemeColors) {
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
    chipSym: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 11, fontWeight: '800', color: '#f5c451', backgroundColor: alpha('#f5c451', 0.15) },
    chipSide: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', fontSize: 12, fontWeight: '800' },
    chipBuy: { color: colors.accent, backgroundColor: alpha(colors.accent, 0.15) },
    chipSell: { color: colors.danger, backgroundColor: alpha(colors.danger, 0.15) },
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
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    code: { color: colors.accent, fontWeight: '700' },
    disabled: { opacity: 0.45 },
    field: { gap: 6 },
    list: { gap: 6 },
    pick: { gap: 6, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
    pickOn: { borderColor: alpha(colors.accent, 0.5) },
    frames: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    frame: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 16 },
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
