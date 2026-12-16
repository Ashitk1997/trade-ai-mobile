import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { PROFIT_PROTECT_PRESETS, type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import { apiFetch } from '@/lib/api';
import { LossGuardFields } from '@/components/LossGuardFields';
import { ProfitProtectFields } from '@/components/ProfitProtectFields';
import { ReentrySlBySymbol } from '@/components/ReentrySlBySymbol';
import { TipLabel } from '@/components/InfoTip';
import {
  EMPTY_LOSS_GUARD_FORM,
  EMPTY_PROFIT_PROTECT_FORM,
  formToPayload,
  reentrySlToForm,
  settingsToForm,
  type ProfitProtectForm,
  type ProfitProtectSettings,
} from '@/lib/profit-protect-types';

type SavedRow = { accountId: string; displayName?: string; accountLogin: string; profitProtect: ProfitProtectSettings | null };

export function ProfitProtectPicker({
  accountIds,
  busy,
  statusMessage,
  onApply,
}: {
  /** Accounts the settings are applied to; the form starts from what is saved on the first one. */
  accountIds: string[];
  busy?: boolean;
  statusMessage?: string;
  onApply: (settings: ProfitProtectSettings) => void | Promise<void>;
}) {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [presetId, setPresetId] = useState<ProfitProtectPresetId>('off');
  const [form, setFormState] = useState<ProfitProtectForm>({ ...EMPTY_PROFIT_PROTECT_FORM, lossGuard: { ...EMPTY_LOSS_GUARD_FORM } });
  const [loadNote, setLoadNote] = useState('');
  const [loading, setLoading] = useState(false);
  /** Once the user edits, a change of selected accounts no longer replaces the form. */
  const edited = useRef(false);
  const setForm: typeof setFormState = (next) => {
    edited.current = true;
    setFormState(next);
  };
  const selectedAccountCount = accountIds.length;
  const accountKey = accountIds.join(',');

  // Start from what is saved on the first selected account, so Apply does not reset the rest.
  useEffect(() => {
    if (!token || !accountKey || edited.current) return;
    let active = true;
    setLoading(true);
    apiFetch<{ accounts?: SavedRow[] }>('/brokers/accounts/manual-profit-protect', { token, skipLoader: true })
      .then((payload) => {
        if (!active || edited.current) return;
        const rows = accountKey.split(',').flatMap((id) => payload.accounts?.find((a) => a.accountId === id) ?? []);
        const first = rows[0];
        if (!first) return;
        const saved = first.profitProtect ?? {};
        setFormState({ ...settingsToForm(saved), reEntrySlBySymbol: reentrySlToForm(saved.reEntrySlBySymbol) });
        setPresetId(saved.enabled ? 'custom' : 'off');
        const same = rows.every((r) => JSON.stringify(r.profitProtect ?? {}) === JSON.stringify(saved));
        setLoadNote(
          same
            ? ''
            : `The selected accounts have different saved settings. Showing ${first.displayName || first.accountLogin}; Apply replaces all of them.`,
        );
      })
      .catch(() => {
        if (active) setLoadNote('Saved settings could not be loaded. Apply replaces what is saved.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      setLoading(false);
    };
  }, [accountKey, token]);

  const activePreset = useMemo(
    () => PROFIT_PROTECT_PRESETS.find((p) => p.id === presetId) ?? PROFIT_PROTECT_PRESETS[0]!,
    [presetId],
  );

  function pickPreset(id: ProfitProtectPresetId) {
    setPresetId(id);
    const preset = PROFIT_PROTECT_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    // Presets cover the profit side only; keep the SL protection and the per-symbol SL as the user set it.
    setForm((prev) => ({
      ...settingsToForm(preset.settings),
      lossGuard: prev.lossGuard ?? { ...EMPTY_LOSS_GUARD_FORM },
      reEntrySlBySymbol: prev.reEntrySlBySymbol,
    }));
  }

  return (
    <View style={styles.wrap}>
      <TipLabel k="ppMain" style={styles.title}>Profit protection</TipLabel>
      <Text style={styles.hint}>
        Same profiles as web · applies to {selectedAccountCount} selected account
        {selectedAccountCount === 1 ? '' : 's'} (TradeAIPro-Manual legs).
      </Text>
      <TipLabel k="ppPreset" style={styles.label}>Profile</TipLabel>
      <View style={styles.presetGrid}>
        {PROFIT_PROTECT_PRESETS.map((preset) => {
          const active = presetId === preset.id;
          return (
            <Pressable
              key={preset.id}
              onPress={() => pickPreset(preset.id)}
              style={[styles.presetCard, active && styles.presetCardActive]}
            >
              <Text style={[styles.presetTitle, active && styles.presetTitleActive]}>{preset.title}</Text>
              <Text style={styles.presetHint} numberOfLines={3}>
                {preset.hint}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {presetId === 'custom' ? (
        <ProfitProtectFields form={form} onChange={(patch) => setForm((f) => ({ ...f, ...patch }))} disabled={busy} />
      ) : null}
      {presetId !== 'off' && presetId !== 'custom' ? (
        <Text style={styles.activeLine}>
          Active: {activePreset.title} — {activePreset.hint}
        </Text>
      ) : null}
      <LossGuardFields
        value={form.lossGuard ?? EMPTY_LOSS_GUARD_FORM}
        onChange={(lossGuard) => setForm((f) => ({ ...f, lossGuard }))}
        disabled={busy}
      />
      {form.enabled || form.lossGuard?.enabled ? (
        <ReentrySlBySymbol
          rows={form.reEntrySlBySymbol ?? []}
          onChange={(reEntrySlBySymbol) => setForm((f) => ({ ...f, reEntrySlBySymbol }))}
          disabled={busy}
        />
      ) : null}
      {loadNote ? <Text style={styles.hint}>{loadNote}</Text> : null}
      {statusMessage ? <Text style={styles.ok}>{statusMessage}</Text> : null}
      <PrimaryButton
        label={busy ? 'Saving…' : `Apply to ${selectedAccountCount} account${selectedAccountCount === 1 ? '' : 's'}`}
        variant="mint"
        loading={busy}
        disabled={busy || loading || selectedAccountCount === 0}
        onPress={() => {
          const payload = formToPayload(form);
          // The API allows at most 20 cycles for manual trades (50 for Telegram).
          void onApply({ ...payload, maxCycles: Math.min(20, payload.maxCycles ?? 2) });
        }}
      />
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 8 },
    title: { color: theme.text, fontSize: 14, fontWeight: '700' },
    hint: { color: theme.muted, fontSize: 11, lineHeight: 16 },
    presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, width: '100%' },
    presetCard: {
      flexGrow: 1,
      flexBasis: '46%',
      maxWidth: '100%',
      minWidth: 140,
      minHeight: 72,
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.line,
      backgroundColor: '#111614',
      overflow: 'hidden',
    },
    presetCardActive: { borderColor: theme.mint, backgroundColor: theme.mintDim },
    presetTitle: { color: theme.text, fontSize: 12, fontWeight: '700' },
    presetTitleActive: { color: theme.mint },
    presetHint: {
      color: theme.quiet,
      fontSize: 10,
      marginTop: 4,
      lineHeight: 14,
      flexShrink: 1,
    },
    label: { color: theme.muted, fontSize: 11, marginTop: 6 },
    activeLine: { color: theme.muted, fontSize: 11, lineHeight: 16 },
    ok: { color: theme.mint, fontSize: 12, fontWeight: '600' },
  });
}