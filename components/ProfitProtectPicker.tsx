import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { PROFIT_PROTECT_PRESETS, type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import { LossGuardFields } from '@/components/LossGuardFields';
import { TipLabel } from '@/components/InfoTip';
import {
  EMPTY_LOSS_GUARD_FORM,
  EMPTY_PROFIT_PROTECT_FORM,
  formToPayload,
  lossGuardFromForm,
  type LossGuardForm,
  settingsToForm,
  type ProfitProtectForm,
  type ProfitProtectSettings,
} from '@/lib/profit-protect-types';

export function ProfitProtectPicker({
  selectedAccountCount,
  busy,
  statusMessage,
  onApply,
}: {
  selectedAccountCount: number;
  busy?: boolean;
  statusMessage?: string;
  onApply: (settings: ProfitProtectSettings) => void | Promise<void>;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [presetId, setPresetId] = useState<ProfitProtectPresetId>('off');
  const [form, setForm] = useState<ProfitProtectForm>({ ...EMPTY_PROFIT_PROTECT_FORM });
  const [lossGuard, setLossGuard] = useState<LossGuardForm>({ ...EMPTY_LOSS_GUARD_FORM });

  const activePreset = useMemo(
    () => PROFIT_PROTECT_PRESETS.find((p) => p.id === presetId) ?? PROFIT_PROTECT_PRESETS[0]!,
    [presetId],
  );

  function pickPreset(id: ProfitProtectPresetId) {
    setPresetId(id);
    const preset = PROFIT_PROTECT_PRESETS.find((p) => p.id === id);
    if (preset) setForm(settingsToForm(preset.settings));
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
      {presetId !== 'off' && presetId === 'custom' ? (
        <View style={styles.custom}>
          <TipLabel k="ppPeakLock" style={styles.label}>Peak lock %</TipLabel>
          <TextInput
            style={styles.input}
            value={form.bookPct}
            onChangeText={(t) => setForm((f) => ({ ...f, bookPct: t }))}
            keyboardType="number-pad"
            placeholderTextColor={colors.quiet}
          />
          <TipLabel k="ppBookRetrace" style={styles.label}>Book retrace % (optional)</TipLabel>
          <TextInput
            style={styles.input}
            value={form.bookRetracePct}
            onChangeText={(t) => setForm((f) => ({ ...f, bookRetracePct: t }))}
            keyboardType="number-pad"
            placeholderTextColor={colors.quiet}
          />
          <TipLabel k="ppBookVolume" style={styles.label}>Partial close %</TipLabel>
          <TextInput
            style={styles.input}
            value={form.bookVolumePct}
            onChangeText={(t) => setForm((f) => ({ ...f, bookVolumePct: t }))}
            keyboardType="number-pad"
            placeholderTextColor={colors.quiet}
          />
          <TipLabel k="ppMinPeak" style={styles.label}>Min peak mode</TipLabel>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={form.minPeakMode}
              onValueChange={(v) => setForm((f) => ({ ...f, minPeakMode: v as 'POINTS' | 'RISK_PCT' }))}
              style={styles.picker}
            >
              <Picker.Item label="Fixed points" value="POINTS" />
              <Picker.Item label="% of SL risk" value="RISK_PCT" />
            </Picker>
          </View>
          <View style={styles.switchRow}>
            <TipLabel k="ppReentry" style={styles.switchLabel}>Re-entry</TipLabel>
            <Switch
              value={form.reEntryEnabled}
              onValueChange={(v) => setForm((f) => ({ ...f, reEntryEnabled: v }))}
              trackColor={{ false: colors.line, true: colors.mintDim }}
              thumbColor={form.reEntryEnabled ? colors.mint : colors.quiet}
            />
          </View>
          <View style={styles.switchRow}>
            <TipLabel k="ppLadder" style={styles.switchLabel}>TP ladder</TipLabel>
            <Switch
              value={form.targetLadderEnabled}
              onValueChange={(v) => setForm((f) => ({ ...f, targetLadderEnabled: v }))}
              trackColor={{ false: colors.line, true: colors.mintDim }}
              thumbColor={form.targetLadderEnabled ? colors.mint : colors.quiet}
            />
          </View>
        </View>
      ) : null}
      {presetId !== 'off' && presetId !== 'custom' ? (
        <Text style={styles.activeLine}>
          Active: {activePreset.title} — {activePreset.hint}
        </Text>
      ) : null}
      <LossGuardFields value={lossGuard} onChange={setLossGuard} disabled={busy} />
      {statusMessage ? <Text style={styles.ok}>{statusMessage}</Text> : null}
      <PrimaryButton
        label={busy ? 'Saving…' : `Apply to ${selectedAccountCount} account${selectedAccountCount === 1 ? '' : 's'}`}
        variant="mint"
        loading={busy}
        disabled={busy || selectedAccountCount === 0}
        onPress={() => void onApply({ ...formToPayload(form), lossGuard: lossGuardFromForm(lossGuard) })}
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
    custom: { gap: 4, marginTop: 4 },
    label: { color: theme.muted, fontSize: 11, marginTop: 6 },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: theme.text,
      backgroundColor: '#111614',
      fontSize: 14,
    },
    pickerWrap: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 8,
      backgroundColor: '#111614',
      marginTop: 4,
    },
    picker: { color: theme.text },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
    switchLabel: { color: theme.text, fontSize: 13 },
    activeLine: { color: theme.muted, fontSize: 11, lineHeight: 16 },
    ok: { color: theme.mint, fontSize: 12, fontWeight: '600' },
  });
}