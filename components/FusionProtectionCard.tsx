import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';

import { LossGuardFields } from '@/components/LossGuardFields';
import { ProfitProtectFields } from '@/components/ProfitProtectFields';
import { ReentrySlBySymbol } from '@/components/ReentrySlBySymbol';
import { Card, Hint, PrimaryButton } from '@/components/ui';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import {
  EMPTY_LOSS_GUARD_FORM,
  formToPayload,
  reentrySlToForm,
  settingsToForm,
  type ProfitProtectForm,
  type ProfitProtectSettings,
} from '@/lib/profit-protect-types';

type FusionAccountRow = { accountId: string; volume: number; profitProtect?: ProfitProtectSettings };
type FusionSettings = { slTrail?: boolean; mt5AutoTradeEveryAlert?: boolean; mt5AutoTradeEnabled?: boolean; mt5AutoTradeAccounts?: FusionAccountRow[] };

/** Same defaults as the API (fusion-ai-profit-protect.ts) for an account saved without settings. */
const FUSION_DEFAULTS: ProfitProtectSettings = {
  minPeakMode: 'RISK_PCT',
  reEntryEnabled: false,
  maxCycles: 0,
  targetLadderEnabled: true,
};

function toForm(saved?: ProfitProtectSettings): ProfitProtectForm {
  return {
    ...settingsToForm({ ...FUSION_DEFAULTS, ...saved, enabled: saved?.enabled !== false }),
    reEntrySlBySymbol: reentrySlToForm(saved?.reEntrySlBySymbol),
  };
}

function toPayload(form: ProfitProtectForm): ProfitProtectSettings {
  const payload = formToPayload(form);
  const cycles = Math.min(5, Math.max(1, payload.maxCycles ?? 1));
  return { ...payload, maxCycles: form.reEntryEnabled ? cycles : 0 };
}

/** Profit protection, SL protection and re-entry SL of Fusion MT5 auto-trade (one set for all its accounts, as on web). */
export function FusionProtectionCard() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const [settings, setSettings] = useState<FusionSettings | null>(null);
  const [form, setForm] = useState<ProfitProtectForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const next = await apiFetch<FusionSettings>('/fusion-agent/settings', { token, skipLoader: true });
      setSettings(next);
      setForm(toForm(next.mt5AutoTradeAccounts?.[0]?.profitProtect));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load Fusion settings');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!token || !form) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      // Accounts and lots are edited on web: take them fresh, so this save only changes the protection.
      const latest = await apiFetch<FusionSettings>('/fusion-agent/settings', { token, skipLoader: true });
      const accounts = latest.mt5AutoTradeAccounts ?? [];
      if (accounts.length === 0) {
        setSettings(latest);
        return;
      }
      const profitProtect = toPayload(form);
      const saved = await apiFetch<FusionSettings>('/fusion-agent/settings', {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          mt5AutoTradeAccounts: accounts.map(({ accountId, volume }) => ({ accountId, volume, profitProtect })),
        }),
      });
      setSettings(saved);
      setForm(toForm(saved.mt5AutoTradeAccounts?.[0]?.profitProtect));
      setMsg(`Saved on ${accounts.length} account(s): profit protect ${profitProtect.enabled ? 'on' : 'off'}, SL protection ${profitProtect.lossGuard?.enabled ? 'on' : 'off'}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save Fusion settings');
    } finally {
      setBusy(false);
    }
  }

  async function saveSwitch(change: Pick<FusionSettings, 'slTrail' | 'mt5AutoTradeEveryAlert'>, done: string) {
    if (!token) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      setSettings(await apiFetch<FusionSettings>('/fusion-agent/settings', { method: 'PATCH', token, body: JSON.stringify(change) }));
      setMsg(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save Fusion settings');
    } finally {
      setBusy(false);
    }
  }

  const count = settings?.mt5AutoTradeAccounts?.length ?? 0;
  const patch = (part: Partial<ProfitProtectForm>) => setForm((f) => (f ? { ...f, ...part } : f));
  return (
    <Card>
      <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>Fusion MT5 protection</Text>
      {error ? <Text style={{ color: colors.danger, marginTop: 6 }}>{error}</Text> : null}
      {msg ? <Text style={{ color: colors.mint, marginTop: 6, fontSize: 12 }}>{msg}</Text> : null}
      {settings ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>SL trail at TP1</Text>
            <Hint>At TP1 the SL moves to the entry. MT5 trades also close 50%; 0.01 lot is held whole. New alerts and trades only.</Hint>
          </View>
          <Switch value={Boolean(settings.slTrail)} disabled={busy} onValueChange={(slTrail) => void saveSwitch({ slTrail }, `SL trail is ${slTrail ? 'on' : 'off'} for new alerts and trades.`)}
            trackColor={{ true: colors.accent, false: colors.line }} />
        </View>
      ) : null}
      {!settings || !form ? (
        error ? <PrimaryButton label="Try again" variant="ghost" onPress={() => void load()} /> : <ActivityIndicator color={colors.accent} />
      ) : count === 0 ? (
        <Hint>No MT5 account is set for Fusion auto-trade. Add one on the web app: Fusion AI Agent, Settings.</Hint>
      ) : (
        <>
          <Hint>
            {`Auto-trade is ${settings.mt5AutoTradeEnabled ? 'ON' : 'OFF'} · ${count} account(s). One set of settings is used for all of them. Accounts, lots and on/off are changed on web.`}
          </Hint>
          {settings.slTrail ? <Hint>SL trail is on: new trades do not use the profit booking below. SL protection still works.</Hint> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Trade every alert</Text>
              <Hint>On: each alert opens its own trade, also while earlier ones run. There is no limit, so several SLs can hit together. Off: one trade at a time per symbol and side.</Hint>
            </View>
            <Switch accessibilityLabel="Trade every alert" value={Boolean(settings.mt5AutoTradeEveryAlert)} disabled={busy}
              onValueChange={(on) => void saveSwitch({ mt5AutoTradeEveryAlert: on }, on ? 'Every new alert is traded.' : 'One trade at a time per symbol and side.')}
              trackColor={{ true: colors.accent, false: colors.line }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Profit protect</Text>
              <Hint>Off: new trades close only at the SL or the last TP of the signal. Running trades keep their rule. Press Save protection to apply.</Hint>
            </View>
            <Switch accessibilityLabel="Profit protect" value={form.enabled} disabled={busy} onValueChange={(enabled) => patch({ enabled })}
              trackColor={{ true: colors.accent, false: colors.line }} />
          </View>
          {form.enabled ? <ProfitProtectFields form={form} onChange={patch} disabled={busy} fusion /> : null}
          <LossGuardFields value={form.lossGuard ?? EMPTY_LOSS_GUARD_FORM} onChange={(lossGuard) => patch({ lossGuard })} disabled={busy} />
          <ReentrySlBySymbol rows={form.reEntrySlBySymbol ?? []} onChange={(reEntrySlBySymbol) => patch({ reEntrySlBySymbol })} disabled={busy} />
          <PrimaryButton label="Save protection" variant="mint" loading={busy} disabled={busy} onPress={() => void save()} />
        </>
      )}
    </Card>
  );
}
