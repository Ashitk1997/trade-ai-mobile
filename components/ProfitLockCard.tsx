import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { ApiError, apiFetch } from '@/lib/api';
import { TipLabel } from '@/components/InfoTip';

export type ProfitLockGate = {
  istDay?: string;
  minProfitMet?: boolean;
  peakPnlUsd?: number;
  lockUsd?: number;
  lockHit?: boolean;
  lockCount?: number;
  bankedUsd?: number;
  stopReason?: string;
};

export type ProfitLockAccount = {
  id: string;
  dailyMinProfitUsd?: number;
  dailyProfitLockGivebackPct?: number;
  dailyProfitLockKeepTrading?: boolean;
  dailyMinProfitGate?: ProfitLockGate | null;
};

function istToday(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

const money = (n?: number) => `$${Number(n ?? 0).toFixed(2)}`;

/**
 * Daily profit lock for one MT5 account: starts when today's profit reaches `start`, then trails the day's peak.
 * If the profit falls back by the give-back share, every trade closes and new trades stay off until tomorrow (IST).
 */
export function ProfitLockCard<T extends ProfitLockAccount>({
  account,
  token,
  onSaved,
}: {
  account: T;
  token: string;
  onSaved: (updated: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [start, setStart] = useState(String(account.dailyMinProfitUsd ?? 0));
  const [giveback, setGiveback] = useState(String(account.dailyProfitLockGivebackPct ?? 30));
  const [keepTrading, setKeepTrading] = useState(account.dailyProfitLockKeepTrading === true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setStart(String(account.dailyMinProfitUsd ?? 0));
    setGiveback(String(account.dailyProfitLockGivebackPct ?? 30));
    setKeepTrading(account.dailyProfitLockKeepTrading === true);
  }, [account.dailyMinProfitUsd, account.dailyProfitLockGivebackPct, account.dailyProfitLockKeepTrading]);

  const startNum = Number(start);
  const gbNum = Number(giveback);
  const startOk = Number.isFinite(startNum) && startNum >= 0;
  const gbOk = Number.isFinite(gbNum) && gbNum >= 5 && gbNum <= 90;
  const dirty =
    startNum !== Number(account.dailyMinProfitUsd ?? 0)
    || gbNum !== Number(account.dailyProfitLockGivebackPct ?? 30)
    || keepTrading !== (account.dailyProfitLockKeepTrading === true);

  const gate = account.dailyMinProfitGate?.istDay === istToday() ? account.dailyMinProfitGate : null;
  const on = Number(account.dailyMinProfitUsd ?? 0) > 0;

  async function save() {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const updated = await apiFetch<T>(`/brokers/accounts/${account.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          dailyMinProfitUsd: startNum,
          dailyProfitLockGivebackPct: Math.round(gbNum),
          dailyProfitLockKeepTrading: keepTrading,
        }),
      });
      onSaved(updated);
      setNote(startNum > 0 ? 'Profit lock saved.' : 'Profit lock turned off.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save profit lock.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Daily profit lock</Text>
      {on ? (
        <Text style={[styles.status, gate?.lockHit && styles.statusHit]}>
          {gate?.lockHit
            ? `Locked today at ${money(gate.lockUsd)}: all trades closed, new trades off till tomorrow.`
            : gate?.minProfitMet
              ? `On · peak ${money(gate.peakPnlUsd)} · lock ${money(gate.lockUsd)}${
                  gate.lockCount ? ` · booked ${money(gate.bankedUsd)} (${gate.lockCount}×)` : ''
                }`
              : 'On · start not reached today'}
        </Text>
      ) : (
        <Text style={styles.status}>Off</Text>
      )}

      <View style={styles.row}>
        <View style={styles.field}>
          <TipLabel k="bkLockStart" style={styles.label}>Start (USD, 0 = off)</TipLabel>
          <TextInput
            value={start}
            onChangeText={setStart}
            keyboardType="decimal-pad"
            placeholder="50"
            placeholderTextColor={colors.quiet}
            style={[styles.input, !startOk && styles.inputBad]}
          />
        </View>
        <View style={styles.field}>
          <TipLabel k="bkLockGiveback" style={styles.label}>Give back (% of peak)</TipLabel>
          <TextInput
            value={giveback}
            onChangeText={setGiveback}
            keyboardType="number-pad"
            placeholder="30"
            placeholderTextColor={colors.quiet}
            style={[styles.input, !gbOk && styles.inputBad]}
          />
        </View>
      </View>
      <View style={styles.switchRow}>
        <TipLabel k="bkLockKeep" style={styles.switchLabel}>Keep trading after the lock (optional)</TipLabel>
        <Switch value={keepTrading} onValueChange={setKeepTrading} />
      </View>
      <Text style={styles.hint}>
        Starts once today&apos;s profit reaches the start, then follows the day&apos;s peak (profit is unlimited). If
        the profit falls back by the give-back %, every trade on this account closes and new trades stay off until
        tomorrow. A day in loss is never touched. Example: start $50, give back 30%: peak $120 → lock $84. With
        &quot;Keep trading&quot; on, new trades are never stopped: open trades close once at $84, the profit is booked
        and the lock re-arms at once at $58.80, while re-entries keep running.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {note ? <Text style={styles.ok}>{note}</Text> : null}
      <PrimaryButton
        label="Save profit lock"
        variant="ghost"
        onPress={() => void save()}
        loading={busy}
        disabled={busy || !dirty || !startOk || !gbOk}
      />
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    box: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line, gap: 8 },
    title: { color: theme.text, fontSize: 14, fontWeight: '700' },
    status: { color: theme.muted, fontSize: 12 },
    statusHit: { color: theme.danger, fontWeight: '600' },
    row: { flexDirection: 'row', gap: 10 },
    field: { flex: 1, gap: 4 },
    label: { color: theme.muted, fontSize: 11 },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: theme.text,
      backgroundColor: theme.bg,
      fontSize: 14,
    },
    inputBad: { borderColor: theme.danger },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    switchLabel: { color: theme.text, fontSize: 12, flex: 1 },
    hint: { color: theme.quiet, fontSize: 11, lineHeight: 16 },
    error: { color: theme.danger, fontSize: 12 },
    ok: { color: theme.accent, fontSize: 12 },
  });
}
