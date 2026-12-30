import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { alpha } from '@/components/IndiaUi';
import { TelegramOnly } from '@/components/TelegramOnly';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { indiaFetch, rupees, type HistoryInsights, type IndiaPositionHistory, type ReportChats, type ReportFile } from '@/lib/india-auto-trade';

const GOLD = '#e7b66c';
const TELEGRAM = '#2aabee';
const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short' });
const whole = (value: number) => rupees(Math.round(value));

/** The top of the Closed tab: net P&L, win rate, the key numbers, the days and the strategies. */
export function ClosedInsights({ history, loading }: { history: IndiaPositionHistory; loading?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const s = history.summary;
  const k = history.insights;
  const up = s.netPnl >= 0;
  const toneOf = (value: number) => ({ color: value > 0 ? colors.accent : value < 0 ? colors.danger : colors.text });
  const losses = k?.losses ?? s.trades - s.wins;
  const tiles = k ? [
    { label: 'Profit factor', value: k.profitFactor === null ? (s.trades ? '∞' : '—') : k.profitFactor.toFixed(2), tone: k.profitFactor === null || k.profitFactor >= 1 ? 1 : -1 },
    { label: 'Max drawdown', value: k.maxDrawdown ? whole(-k.maxDrawdown) : '—', tone: k.maxDrawdown ? -1 : 0 },
    { label: 'Avg win', value: k.avgWin ? whole(k.avgWin) : '—', tone: 1 },
    { label: 'Avg loss', value: k.avgLoss ? whole(k.avgLoss) : '—', tone: -1 },
    { label: 'Best trade', value: k.best ? whole(k.best.netPnl) : '—', sub: k.best ? `${k.best.contract} · ${shortDay(k.best.tradingDay)}` : '', tone: 1 },
    { label: 'Worst trade', value: k.worst ? whole(k.worst.netPnl) : '—', sub: k.worst ? `${k.worst.contract} · ${shortDay(k.worst.tradingDay)}` : '', tone: -1 },
    ...(k.high?.trades ? [
      { label: 'High P&L', value: whole(k.high.pnl), sub: `${k.high.points > 0 ? '+' : ''}${Math.round(k.high.points * 100) / 100} pts · held to best`, tone: 2 },
      { label: 'Missed profit', value: whole(k.high.missed), sub: `High P&L − P&L · ${k.high.trades} ${k.high.trades === 1 ? 'trade' : 'trades'}`, tone: 2 },
    ] : []),
  ] : [];
  const toneColor = (tone: number) => (tone === 2 ? GOLD : tone > 0 ? colors.accent : tone < 0 ? colors.danger : colors.text);
  const bestGroup = Math.max(1, ...(k?.byStrategy ?? []).map((g) => Math.abs(g.netPnl)));

  return (
    <View style={styles.wrap}>
      <View style={[styles.hero, { borderColor: alpha(up ? colors.accent : colors.danger, 0.45) }]}>
        <View style={[styles.glow, { backgroundColor: alpha(up ? colors.accent : colors.danger, 0.14) }]} pointerEvents="none" />
        <View style={styles.heroTop}>
          <Text style={styles.label}>NET P&amp;L · AFTER CHARGES</Text>
          {loading ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        </View>
        <Text style={[styles.net, toneOf(s.netPnl)]} numberOfLines={1} adjustsFontSizeToFit>{rupees(s.netPnl)}</Text>
        <Text style={styles.heroLine}>
          Gross <Text style={[styles.num, toneOf(s.pnl)]}>{rupees(s.pnl)}</Text>
          {'  ·  '}Charges <Text style={[styles.num, { color: colors.danger }]}>−{rupees(s.charges)}</Text>
        </Text>
        <View style={styles.rateRow}>
          <Text style={styles.heroLine}>
            <Text style={styles.num}>{s.trades}</Text> {s.trades === 1 ? 'trade' : 'trades'}  ·  <Text style={[styles.num, { color: colors.accent }]}>{s.wins}W</Text>
            {' / '}<Text style={[styles.num, { color: colors.danger }]}>{losses}L</Text>
          </Text>
          <Text style={[styles.rate, { color: s.winRate >= 50 ? colors.accent : colors.danger }]}>{s.winRate}% win</Text>
        </View>
        <View style={styles.rateTrack}>
          <View style={[styles.rateFill, { width: `${Math.min(100, s.winRate)}%`, backgroundColor: s.winRate >= 50 ? colors.accent : colors.danger }]} />
        </View>
      </View>

      {k && s.trades ? (
        <>
          <View style={styles.tiles}>
            {tiles.map((tile) => (
              <View key={tile.label} style={styles.tile}>
                <Text style={styles.label}>{tile.label.toUpperCase()}</Text>
                <Text style={[styles.tileValue, { color: toneColor(tile.tone) }]} numberOfLines={1} adjustsFontSizeToFit>{tile.value}</Text>
                {tile.sub ? <Text style={styles.tileSub} numberOfLines={1}>{tile.sub}</Text> : null}
              </View>
            ))}
          </View>
          {k.daily.length > 1 ? <DailyBars daily={k.daily} /> : null}
          <View style={styles.card}>
            <Text style={styles.label}>BY STRATEGY</Text>
            {k.byStrategy.slice(0, 6).map((g) => (
              <View key={g.id} style={styles.group}>
                <View style={styles.groupTop}>
                  <Text style={styles.groupName} numberOfLines={1}>{g.name}</Text>
                  <Text style={[styles.num, toneOf(g.netPnl)]}>{whole(g.netPnl)}</Text>
                </View>
                <View style={styles.meter}>
                  <View style={[styles.meterFill, {
                    width: `${Math.max(3, (Math.abs(g.netPnl) / bestGroup) * 100)}%`, backgroundColor: g.netPnl >= 0 ? colors.accent : colors.danger,
                  }]} />
                </View>
                <Text style={styles.tileSub}>{g.trades} {g.trades === 1 ? 'trade' : 'trades'} · {g.winRate}% win</Text>
              </View>
            ))}
            {k.byIndex.length > 1 ? (
              <View style={styles.chips}>
                {k.byIndex.map((g) => (
                  <View key={g.id} style={styles.chip}>
                    <Text style={styles.chipText}>{g.name} <Text style={[styles.num, toneOf(g.netPnl)]}>{whole(g.netPnl)}</Text></Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** Day net as bars around a zero line; tap a bar to see the day. */
function DailyBars({ daily }: { daily: HistoryInsights['daily'] }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const shown = daily.slice(-30);
  const maxUp = Math.max(0, ...shown.map((d) => d.netPnl));
  const maxDown = Math.max(0, ...shown.map((d) => -d.netPnl));
  const span = maxUp + maxDown || 1;
  const height = 120;
  const upH = (maxUp / span) * height;
  const day = shown[picked ?? shown.length - 1];
  return (
    <View style={styles.card}>
      <Text style={styles.label}>DAILY NET P&amp;L{daily.length > shown.length ? ` · LAST ${shown.length} DAYS` : ''}</Text>
      <Text style={styles.tileSub}>
        {shortDay(day.day)} · {day.trades} {day.trades === 1 ? 'trade' : 'trades'} · Day{' '}
        <Text style={[styles.num, { color: day.netPnl >= 0 ? colors.accent : colors.danger }]}>{whole(day.netPnl)}</Text>
        {'  ·  '}Total <Text style={[styles.num, { color: day.cumulative >= 0 ? colors.accent : colors.danger }]}>{whole(day.cumulative)}</Text>
      </Text>
      <View style={[styles.bars, { height }]}>
        <View style={[styles.zero, { top: upH }]} />
        {shown.map((d, i) => {
          const h = Math.max(2, (Math.abs(d.netPnl) / span) * height);
          return (
            <Pressable key={d.day} style={styles.barCol} onPress={() => setPicked(i)}>
              <View style={{ height: d.netPnl >= 0 ? upH - h : upH }} />
              <View style={[styles.bar, {
                height: h, backgroundColor: d.netPnl >= 0 ? colors.accent : colors.danger, opacity: picked === null || picked === i ? 1 : 0.45,
              }]} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.barLabels}>
        <Text style={styles.axis}>{shortDay(shown[0].day)}</Text>
        <Text style={styles.axis}>{shortDay(shown[shown.length - 1].day)}</Text>
      </View>
    </View>
  );
}

/** Saves the file in the app's cache and opens the share sheet (Files, Drive, WhatsApp, Telegram…). */
async function shareFile(file: ReportFile) {
  const out = new File(Paths.cache, file.filename);
  if (out.exists) out.delete();
  out.create();
  out.write(file.data, { encoding: 'base64' });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const pdf = file.mimeType === 'application/pdf';
  await Sharing.shareAsync(out.uri, {
    mimeType: file.mimeType, dialogTitle: 'Positions report', UTI: pdf ? 'com.adobe.pdf' : 'public.comma-separated-values-text',
  });
}

/** PDF or CSV of the filtered history to save or share, or the summary picture and the PDF sent to the user's Telegram chat. */
export function ReportActions({ query, token, disabled }: { query: string; token: string | null; disabled: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState<'pdf' | 'csv' | 'telegram' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [chats, setChats] = useState<ReportChats | null>(null);
  const [chatId, setChatId] = useState('');

  async function download(format: 'pdf' | 'csv') {
    if (!token) return;
    setBusy(format);
    setMessage(null);
    try {
      const file = await indiaFetch<ReportFile>(`positions/history/export?${query}&format=${format}`, token);
      await shareFile(file);
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not make the report.' });
    } finally {
      setBusy(null);
    }
  }

  async function toggleTelegram() {
    setOpen(!open);
    setMessage(null);
    if (chats || !token) return;
    try {
      const next = await indiaFetch<ReportChats>('positions/report-chats', token);
      setChats(next);
      setChatId(next.chats[0]?.id ?? '');
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not load your Telegram chats.' });
    }
  }

  async function send() {
    if (!token || !chatId) return;
    setBusy('telegram');
    setMessage(null);
    try {
      const body: Record<string, string> = { chatId };
      query.split('&').forEach((pair) => {
        const [key, value = ''] = pair.split('=');
        if (key && key !== 'page') body[key] = decodeURIComponent(value);
      });
      const result = await indiaFetch<{ trades: number }>('positions/history/telegram', token, 'POST', body);
      setMessage({ ok: true, text: `Sent to Telegram: summary picture and PDF (${result.trades} ${result.trades === 1 ? 'trade' : 'trades'}).` });
      setOpen(false);
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not send to Telegram.' });
    } finally {
      setBusy(null);
    }
  }

  const button = (id: 'pdf' | 'csv' | 'telegram', label: string, color: string, onPress: () => void) => (
    <Pressable
      key={id} disabled={disabled || busy !== null} onPress={onPress}
      style={({ pressed }) => [styles.action, { borderColor: alpha(color, 0.5), backgroundColor: alpha(color, 0.08) }, (disabled || busy !== null) && styles.disabled, pressed && styles.pressed]}
    >
      {busy === id ? <ActivityIndicator size="small" color={color} /> : null}
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.actionsWrap}>
      <View style={styles.actions}>
        {button('pdf', 'PDF', GOLD, () => void download('pdf'))}
        {button('csv', 'CSV', colors.text, () => void download('csv'))}
        <TelegramOnly>{button('telegram', 'Telegram', TELEGRAM, () => void toggleTelegram())}</TelegramOnly>
      </View>
      {open ? (
        <View style={styles.card}>
          <Text style={styles.popTitle}>Send report to Telegram</Text>
          {!chats ? (
            <ActivityIndicator color={colors.accent} />
          ) : !chats.configured ? (
            <Text style={styles.tileSub}>Telegram is not set up on this server.</Text>
          ) : chats.chats.length === 0 ? (
            <Text style={styles.tileSub}>No Telegram chat is linked to your account. Add your chat ID on India alerts or on Auto trade, then try again.</Text>
          ) : (
            <>
              {chats.chats.map((chat) => (
                <Pressable key={chat.id} onPress={() => setChatId(chat.id)} style={[styles.chatRow, chatId === chat.id && { borderColor: TELEGRAM, backgroundColor: alpha(TELEGRAM, 0.1) }]}>
                  <View style={[styles.radio, chatId === chat.id && { borderColor: TELEGRAM, backgroundColor: TELEGRAM }]} />
                  <Text style={styles.chatText} numberOfLines={1}>{chat.label}</Text>
                </Pressable>
              ))}
              <Text style={styles.tileSub}>The summary picture and the PDF, for the filters you picked.</Text>
              <Pressable
                disabled={busy !== null || !chatId} onPress={() => void send()}
                style={({ pressed }) => [styles.send, (busy !== null || !chatId) && styles.disabled, pressed && styles.pressed]}
              >
                {busy === 'telegram' ? <ActivityIndicator size="small" color="#fff" /> : null}
                <Text style={styles.sendText}>Send now</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}
      {message ? <Text style={[styles.message, { color: message.ok ? colors.accent : colors.danger }]}>{message.text}</Text> : null}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 10 },
    label: { color: colors.muted, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
    num: { fontWeight: '800', fontVariant: ['tabular-nums'] },
    hero: {
      gap: 6, padding: 16, overflow: 'hidden', borderRadius: 18, borderWidth: 1, backgroundColor: colors.panel,
    },
    glow: { position: 'absolute', top: -80, left: -60, width: 240, height: 200, borderRadius: 120 },
    heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    net: { fontSize: 34, fontWeight: '900', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
    heroLine: { color: colors.muted, fontSize: 12.5 },
    rateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
    rate: { fontSize: 13, fontWeight: '900' },
    rateTrack: { height: 6, overflow: 'hidden', borderRadius: 99, backgroundColor: alpha(colors.text, 0.08) },
    rateFill: { height: '100%', borderRadius: 99 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: {
      flexBasis: '48%', flexGrow: 1, gap: 4, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel,
    },
    tileValue: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
    tileSub: { color: colors.quiet, fontSize: 11.5 },
    card: { gap: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    bars: { flexDirection: 'row', alignItems: 'flex-start', gap: 3, marginTop: 4 },
    zero: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.line },
    barCol: { flex: 1, height: '100%' },
    bar: { borderRadius: 3, minWidth: 3 },
    barLabels: { flexDirection: 'row', justifyContent: 'space-between' },
    axis: { color: colors.quiet, fontSize: 10 },
    group: { gap: 4, marginTop: 4 },
    groupTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    groupName: { flexShrink: 1, color: colors.text, fontSize: 13, fontWeight: '700' },
    meter: { height: 5, overflow: 'hidden', borderRadius: 99, backgroundColor: alpha(colors.text, 0.07) },
    meterFill: { height: '100%', borderRadius: 99 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
    chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: colors.line },
    chipText: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
    actionsWrap: { gap: 8 },
    actions: { flexDirection: 'row', gap: 8 },
    action: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: 11, borderWidth: 1,
    },
    actionText: { fontSize: 13.5, fontWeight: '800' },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
    popTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    chatRow: {
      flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    },
    radio: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.muted },
    chatText: { flex: 1, color: colors.text, fontSize: 12.5, fontWeight: '600' },
    send: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 42, borderRadius: 11, backgroundColor: TELEGRAM,
    },
    sendText: { color: '#fff', fontSize: 14, fontWeight: '800' },
    message: { fontSize: 12.5, fontWeight: '600' },
  });
}
