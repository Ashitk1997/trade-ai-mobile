import { StyleSheet, Switch, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';

import { TipLabel } from '@/components/InfoTip';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { FieldHelpKey } from '@/lib/field-help';
import type { ProfitProtectForm } from '@/lib/profit-protect-types';

type TextKey =
  | 'bookPct' | 'bookRetracePct' | 'bookVolumePct' | 'fullCloseRetracePct' | 'minPeakPoints' | 'minRiskPct'
  | 'reEntrySlPoints' | 'maxCycles' | 'targetLadderTp1Pct' | 'targetLadderTp2Pct';
type SwitchKey = 'reEntryEnabled' | 'reEntryUseLastBookVolume' | 'untilTpOnly' | 'oppositeFilter' | 'targetLadderEnabled';

/** Every profit-protection field, shared by Manual trade (custom), Telegram and Fusion. */
export function ProfitProtectFields({
  form,
  onChange,
  disabled,
  fusion,
}: {
  form: ProfitProtectForm;
  onChange: (patch: Partial<ProfitProtectForm>) => void;
  disabled?: boolean;
  /** Fusion fixes the other fields itself; show only the ones its web settings offer. */
  fusion?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const field = (k: TextKey, tip: FieldHelpKey, label: string, placeholder?: string) => (
    <View key={k}>
      <TipLabel k={tip} style={styles.label}>{label}</TipLabel>
      <TextInput
        style={styles.input}
        value={form[k]}
        editable={!disabled}
        onChangeText={(t) => onChange({ [k]: t })}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor={colors.quiet}
        accessibilityLabel={label}
      />
    </View>
  );
  const toggle = (k: SwitchKey, tip: FieldHelpKey, label: string) => (
    <View key={k} style={styles.switchRow}>
      <View style={styles.switchText}><TipLabel k={tip} style={styles.switchLabel}>{label}</TipLabel></View>
      <Switch
        value={form[k]}
        disabled={disabled}
        onValueChange={(v) => onChange({ [k]: v })}
        trackColor={{ false: colors.line, true: colors.mintDim }}
        thumbColor={form[k] ? colors.mint : colors.quiet}
      />
    </View>
  );

  return (
    <View style={styles.wrap}>
      {field('bookPct', 'ppPeakLock', 'Peak lock %', '75')}
      {field('bookRetracePct', 'ppBookRetrace', 'Book retrace % (optional)', 'Auto')}
      {field('bookVolumePct', 'ppBookVolume', 'Partial close %', '50')}
      {fusion ? null : (
        <>
          {field('fullCloseRetracePct', 'ppFullRetrace', 'Full close retrace % (0 = off)', '40')}
          <TipLabel k="ppMinPeak" style={styles.label}>Min peak mode</TipLabel>
          <View style={styles.pickerWrap}>
            <Picker
              selectedValue={form.minPeakMode}
              enabled={!disabled}
              onValueChange={(v) => onChange({ minPeakMode: v as 'POINTS' | 'RISK_PCT' })}
              style={styles.picker}
            >
              <Picker.Item label="Fixed points" value="POINTS" />
              <Picker.Item label="% of SL risk" value="RISK_PCT" />
            </Picker>
          </View>
          {form.minPeakMode === 'RISK_PCT'
            ? field('minRiskPct', 'ppMinPeak', 'Min peak (% of SL risk)', '50')
            : field('minPeakPoints', 'ppMinPeak', 'Min peak (points)', '10')}
        </>
      )}
      {toggle('reEntryEnabled', 'ppReentry', 'Re-entry after book')}
      {form.reEntryEnabled ? (
        <>
          {field('reEntrySlPoints', 'ppReentrySl', 'General re-entry SL (points)', '10')}
          {field('maxCycles', 'ppMaxCycles', fusion ? 'Max cycles (1–5)' : 'Max cycles (0 = unlimited)', fusion ? '1' : '2')}
          {fusion ? null : toggle('reEntryUseLastBookVolume', 'ppReentryVolume', 'Re-entry volume = last book close')}
        </>
      ) : null}
      {fusion ? null : (
        <>
          {toggle('untilTpOnly', 'ppUntilTp', 'Until TP only')}
          {toggle('oppositeFilter', 'ppOpposite', 'Stop if price hits signal SL')}
          {toggle('targetLadderEnabled', 'ppLadder', 'TP1 / TP2 ladder')}
          {form.targetLadderEnabled ? (
            <>
              {field('targetLadderTp1Pct', 'tgLadderPct', 'TP1 close (% of entry lots)', '25')}
              {field('targetLadderTp2Pct', 'tgLadderPct', 'TP2 close (% of entry lots)', '25')}
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 4, marginTop: 4 },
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
    pickerWrap: { borderWidth: 1, borderColor: theme.line, borderRadius: 8, backgroundColor: '#111614', marginTop: 4 },
    picker: { color: theme.text },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 },
    switchText: { flex: 1, minWidth: 0 },
    switchLabel: { color: theme.text, fontSize: 13 },
  });
}
