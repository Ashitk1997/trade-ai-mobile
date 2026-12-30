import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { alpha, Badge, SectionTitle } from '@/components/IndiaUi';
import { Card, Hint, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { indiaFetch, istTime, rupees, type IndiaOverview } from '@/lib/india-auto-trade';
import { FUSION_INDICES } from '@/lib/india-fusion';
import {
  FUSION_AUTO_UNTIL, fusionAutoChanges, fusionAutoForm, fusionAutoGoesLive, fusionAutoProblem, fusionAutoRows, sendFusionAuto,
  type FusionAutoForm,
} from '@/lib/india-fusion-auto';

const REFRESH_MS = 30_000;
const openAutoTrade = () => router.push('/(menu)/india-auto-trade');

/** Broker account, paper or live, indices and lots for India Fusion AI. The orders are placed by India auto trade. */
export function IndiaFusionAutoTrade({ token }: { token: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [data, setData] = useState<IndiaOverview | null>(null);
  const [now, setNow] = useState(0);
  const [loadError, setLoadError] = useState('');
  /** Unsaved changes; null = the form shows what runs now. */
  const [draft, setDraft] = useState<FusionAutoForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await indiaFetch<IndiaOverview>('overview', token));
      setNow(Date.now());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load the auto trade settings.');
    }
  }, [token]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]));

  if (!data) {
    return (
      <Card>
        <SectionTitle title="Auto trade settings" />
        {loadError ? <><Text style={styles.error}>{loadError}</Text><PrimaryButton label="Try again" onPress={() => void load()} /></> : <ActivityIndicator color={colors.accent} />}
      </Card>
    );
  }

  const { account } = data;
  const strategy = data.options.strategies.find((row) => row.id === 'FUSION_AI');
  const rows = fusionAutoRows(data.deployments);
  const running = rows.some((row) => row.enabled);
  const form = draft ?? fusionAutoForm(rows, FUSION_INDICES);
  const brokerName = data.options.brokers.find((row) => row.id === account?.brokerId)?.name ?? account?.brokerId ?? 'broker';
  const loginEnded = account !== null && new Date(account.tokenExpiresAt).getTime() <= now;
  const maxLots = data.live?.maxLots ?? 0;
  const problem = fusionAutoProblem(form, maxLots);
  const changes = problem ? [] : fusionAutoChanges(form, rows);
  const goesLive = fusionAutoGoesLive(form, rows);
  const mixed = new Set(rows.filter((row) => row.enabled).map((row) => row.mode ?? 'PAPER')).size > 1;
  const blocked = !data.planAllowed || strategy?.locked ? 'Your plan does not include this. Auto trade needs the India plan or add-on.'
    : !strategy ? 'India Fusion AI is switched off for auto trade on your account.'
      : !account ? 'Connect a broker account first.' : '';
  const edit = (change: Partial<FusionAutoForm>) => { setNotice(''); setDraft({ ...form, ...change }); };
  const pick = (index: string, change: Partial<{ on: boolean; lots: string }>) =>
    edit({ picks: { ...form.picks, [index]: { ...form.picks[index], ...change } } });

  async function send(list: ReturnType<typeof fusionAutoChanges>, done: string) {
    setBusy(true);
    setProblems([]);
    setNotice('');
    const failed = await sendFusionAuto(list, (path, method, body) => indiaFetch(path, token, method, body));
    await load();
    // The unsaved form stays after a problem, so Save tries only what is still missing.
    if (!failed.length) { setDraft(null); setNotice(done); }
    setProblems(failed);
    setBusy(false);
  }
  const save = () => void send(changes, running ? 'Settings saved. They apply from the next trade.' : `Auto trade started${form.mode === 'LIVE' ? ' with real orders' : ' on paper'}.`);

  function toggle() {
    setNotice('');
    setProblems([]);
    if (running) {
      const stops = rows.filter((row) => row.enabled).map((row) => ({ underlying: row.underlying, id: row._id, patch: { enabled: false } }));
      void send(stops, 'Auto trade stopped. A trade that is open still runs to its own exit.');
    } else setDraft(draft ? null : form);
  }

  const showForm = running || draft !== null;
  const track = { true: colors.accent, false: colors.line };
  const live = rows.some((row) => row.enabled && row.mode === 'LIVE');
  return (
    <Card>
      <SectionTitle title="Auto trade settings" right={<Badge label={running ? (live ? 'LIVE' : 'PAPER') : 'OFF'} tone={running ? (live ? 'bad' : 'good') : 'neutral'} />} />

      <Text style={styles.label}>Broker account</Text>
      {account ? (
        <>
          <View style={[styles.row, styles.selected]}>
            <Text style={[styles.label, { flex: 1 }]}>✓ {brokerName} · {account.clientId}</Text>
          </View>
          {loginEnded ? (
            <>
              <Text style={styles.error}>The {brokerName} login has ended. Live trading needs it.</Text>
              <PrimaryButton label="Log in again" onPress={openAutoTrade} />
            </>
          ) : <Hint>{`Logged in till ${istTime(account.tokenExpiresAt)}. One account can be connected; change it on the Auto trade screen.`}</Hint>}
        </>
      ) : <PrimaryButton label="Connect broker" onPress={openAutoTrade} />}

      <Row title="Auto trade" hint={running ? 'On: new trades are taken by themselves' : draft ? 'Choose below, then tap Start auto trade' : 'Off: no trade is taken'}>
        <Switch accessibilityLabel="Auto trade" value={showForm} disabled={busy || (!running && blocked !== '')} onValueChange={toggle} trackColor={track} />
      </Row>
      {blocked ? <Hint>{blocked}</Hint> : null}
      {running && !data.engineRunning ? <Text style={styles.error}>The trading engine is not running on the server, so nothing is traded now.</Text> : null}

      {showForm ? (
        <>
          <Text style={styles.label}>Paper or live</Text>
          <Segment
            value={form.mode} disabled={busy} onPick={(mode) => edit({ mode })}
            options={[{ value: 'PAPER', label: 'Paper' }, { value: 'LIVE', label: 'Live', disabled: form.mode !== 'LIVE' && !data.live?.allowed }]}
          />
          <Hint>{data.live?.allowed ? 'Live places real orders with your broker.' : 'Live trading is not open for your account yet.'}</Hint>
          {mixed ? <Hint>{`Now some indices run live and some on paper. Saving a change sets all of them to ${form.mode === 'LIVE' ? 'live' : 'paper'}.`}</Hint> : null}

          <Text style={styles.label}>Index and lots</Text>
          {FUSION_INDICES.map((index) => {
            const row = rows.find((one) => one.underlying === index);
            const { on, lots } = form.picks[index];
            return (
              <View key={index}>
                <View style={styles.row}>
                  <Switch accessibilityLabel={index} value={on} disabled={busy} onValueChange={(value) => pick(index, { on: value })} trackColor={track} />
                  <Text style={[styles.label, { flex: 1 }]}>{index}</Text>
                  {row?.enabled ? <Badge label={row.mode === 'LIVE' ? 'LIVE' : 'PAPER'} tone={row.mode === 'LIVE' ? 'bad' : 'good'} /> : null}
                  <Text style={styles.hint}>Lots</Text>
                  <TextInput
                    accessibilityLabel={`${index} lots`} style={[styles.lots, !on && { opacity: 0.5 }]} value={lots} editable={!busy && on}
                    keyboardType="number-pad" onChangeText={(value) => pick(index, { lots: value })}
                  />
                </View>
                {row?.enabled && row.lastError ? <Text style={styles.error}>{row.lastError}</Text> : null}
              </View>
            );
          })}
          <Hint>BANKNIFTY lost in the backtest.</Hint>

          <Text style={styles.label}>New trades until</Text>
          <Segment value={form.entryUntil} disabled={busy} onPick={(entryUntil) => edit({ entryUntil })} options={FUSION_AUTO_UNTIL} />
          <Row title="SL trail for auto trade" hint="At TP1 half is sold and the SL moves to the entry. 1 lot is held, only its SL moves">
            <Switch accessibilityLabel="SL trail for auto trade" value={form.slTrail} disabled={busy} onValueChange={(slTrail) => edit({ slTrail })} trackColor={track} />
          </Row>

          {form.mode === 'LIVE' ? (
            <Hint>{`Live limits: ${maxLots} lots a trade, and live trading stops for the day at a loss of ${rupees(data.live?.maxDailyLoss ?? 0)}. Change them on the Auto trade screen.`}</Hint>
          ) : null}
          {problem ? <Text style={styles.error}>{problem}</Text> : null}
          <PrimaryButton
            label={running ? 'Save changes' : 'Start auto trade'} loading={busy}
            disabled={busy || problem !== '' || changes.length === 0 || blocked !== ''}
            onPress={() => (goesLive.length ? setConfirm(true) : save())}
          />
          {draft ? <PrimaryButton label="Cancel" variant="ghost" disabled={busy} onPress={() => { setDraft(null); setProblems([]); }} /> : null}
        </>
      ) : null}
      {problems.map((text) => <Text key={text} style={styles.error}>{text}</Text>)}
      {notice ? <Hint>{notice}</Hint> : null}
      {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
      <Hint>
        Auto trade uses the candle score only, the same as the backtest, so it can differ from the alerts, which also read the option chain and news.
      </Hint>
      <PrimaryButton label="Open Auto trade" variant="ghost" onPress={openAutoTrade} />

      <ConfirmActionModal
        visible={confirm}
        title="Trade India Fusion AI live?"
        message={`From the next setup it buys and sells real options in your ${brokerName} account (${goesLive.map((index) => `${index} ${form.picks[index].lots} ${Number(form.picks[index].lots) === 1 ? 'lot' : 'lots'}`).join(', ')}), with a stop order at the broker. Losses are real. Live trades stop for the day at a loss of ${rupees(data.live?.maxDailyLoss ?? 0)}.`}
        confirmLabel="Yes, trade live"
        onClose={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); save(); }}
      />
    </Card>
  );
}

function Row({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      {children}
    </View>
  );
}

function Segment<T extends string>({ value, options, disabled, onPick }: {
  value: T; options: Array<{ value: T; label: string; disabled?: boolean }>; disabled: boolean; onPick: (value: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.seg}>
      {options.map((option) => (
        <Pressable
          key={option.value} accessibilityRole="radio" accessibilityState={{ checked: value === option.value }} disabled={disabled || option.disabled}
          style={[styles.segItem, value === option.value && styles.segOn, option.disabled && { opacity: 0.45 }]} onPress={() => onPick(option.value)}
        >
          <Text style={[styles.segText, value === option.value && styles.segTextOn]}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  label: { color: c.text, fontSize: 13, fontWeight: '700' },
  hint: { color: c.quiet, fontSize: 11 },
  error: { color: c.danger, fontSize: 12, marginVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: alpha(c.muted, 0.05) },
  selected: { borderColor: alpha(c.accent, 0.6), backgroundColor: c.accentDim },
  lots: { width: 64, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: c.line, color: c.text, textAlign: 'center' },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: alpha(c.muted, 0.06), gap: 3 },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segOn: { backgroundColor: c.accentDim, borderWidth: 1, borderColor: alpha(c.accent, 0.6) },
  segText: { color: c.muted, fontSize: 12, fontWeight: '800' },
  segTextOn: { color: c.accent },
});
