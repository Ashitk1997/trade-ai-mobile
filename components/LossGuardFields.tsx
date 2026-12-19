import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { InfoTip, TipLabel } from '@/components/InfoTip';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { lossGuardUsdExamples, type LossGuardForm } from '@/lib/profit-protect-types';

/**
 * "Early exit before SL + re-entry" settings (same rules as web `loss-guard-fields.tsx`).
 * Off by default; works with or without profit protection.
 */
export function LossGuardFields({
  value,
  onChange,
  disabled,
}: {
  value: LossGuardForm;
  onChange: (next: LossGuardForm) => void;
  disabled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const pips = Number.parseFloat(value.bufferPips);
  const goldMove = Number.isFinite(pips) ? (pips * 0.1).toFixed(1) : '—';
  const exitAt = Number.isFinite(pips) ? (4000 - pips * 0.1).toFixed(1) : '…';
  const usdMode = value.bufferMode === 'usd';
  const usd = Number.parseFloat(value.bufferUsd);
  const usdMove = Number.isFinite(usd) && usd > 0 ? usd : 1;
  const examples = lossGuardUsdExamples(value.bufferUsd);
  return (
    <View style={styles.wrap}>
      <View style={styles.switchRow}>
        <View style={styles.switchText}><TipLabel k="lgMain" style={styles.switchLabel}>SL protection: early exit before SL + re-entry</TipLabel></View>
        <Switch
          value={value.enabled}
          disabled={disabled}
          onValueChange={(enabled) => onChange({ ...value, enabled })}
          trackColor={{ false: colors.line, true: colors.mintDim }}
          thumbColor={value.enabled ? colors.mint : colors.quiet}
        />
      </View>
      {value.enabled ? (
        <>
          <View style={styles.modeRow}>
            {(['usd', 'pips'] as const).map((mode) => (
              <Pressable
                key={mode}
                disabled={disabled}
                onPress={() => onChange({ ...value, bufferMode: mode })}
                style={[styles.modeBtn, value.bufferMode === mode && styles.modeBtnOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: value.bufferMode === mode }}
              >
                <Text style={[styles.modeText, value.bufferMode === mode && styles.modeTextOn]}>
                  {mode === 'usd' ? '$ per 0.01 lot' : 'Pips'}
                </Text>
              </Pressable>
            ))}
            <View style={{ justifyContent: 'center' }}>
              <InfoTip k="lgMode" />
            </View>
          </View>
          {usdMode ? (
            <>
              <TipLabel k="lgUsd" style={styles.label}>Exit at loss of ($ per 0.01 lot)</TipLabel>
              <TextInput
                style={styles.input}
                value={value.bufferUsd}
                editable={!disabled}
                onChangeText={(bufferUsd) => onChange({ ...value, bufferUsd })}
                keyboardType="decimal-pad"
                placeholder="1"
                placeholderTextColor={colors.quiet}
              />
            </>
          ) : (
            <>
              <TipLabel k="lgPips" style={styles.label}>Exit after (pips past entry)</TipLabel>
              <TextInput
                style={styles.input}
                value={value.bufferPips}
                editable={!disabled}
                onChangeText={(bufferPips) => onChange({ ...value, bufferPips })}
                keyboardType="decimal-pad"
                placeholder="30"
                placeholderTextColor={colors.quiet}
              />
            </>
          )}
          <TipLabel k="lgDelay" style={styles.label}>Re-entry wait (seconds)</TipLabel>
          <TextInput
            style={styles.input}
            value={value.reEntryDelaySec}
            editable={!disabled}
            onChangeText={(reEntryDelaySec) => onChange({ ...value, reEntryDelaySec })}
            keyboardType="number-pad"
            placeholder="10"
            placeholderTextColor={colors.quiet}
          />
          {usdMode ? (
            <Text style={styles.hint}>
              {examples ? `${examples}. ` : ''}The amount grows with the lot size. On XAUUSD ${usdMove} per 0.01 lot is{' '}
              {usdMove.toFixed(2)} in price: BUY 4000 with SL 3990 closes at {(4000 - usdMove).toFixed(2)}. If price stays
              back past that level for the wait time, it re-enters with the same lot, SL and TP, until the original SL (or
              TP) is touched. Uses the broker&apos;s tick value; if the broker does not give it, nothing is closed. Each
              exit costs about this amount plus spread and slippage.
            </Text>
          ) : (
            <Text style={styles.hint}>
              Example BUY 4000, SL 3990, {value.bufferPips || '30'} pips on XAUUSD (1 pip = 0.1 → {goldMove}): at {exitAt}{' '}
              the whole position closes. If price stays back above that level for the wait time, it re-enters with the
              same lot, SL and TP. Repeats until the original SL (or TP) is touched. Each exit costs about the buffer plus
              spread.
            </Text>
          )}
          <View style={[styles.switchRow, { marginTop: 10 }]}>
            <View style={styles.switchText}><TipLabel k="lgAi" style={styles.switchLabel}>AI re-entry (Fusion direction)</TipLabel></View>
            <Switch
              value={value.aiReentry}
              disabled={disabled}
              onValueChange={(aiReentry) => onChange({ ...value, aiReentry })}
              trackColor={{ false: colors.line, true: colors.mintDim }}
              thumbColor={value.aiReentry ? colors.mint : colors.quiet}
            />
          </View>
          {value.aiReentry ? (
            <>
              <TipLabel k="lgAiSl" style={styles.label}>Re-entry SL (points from entry)</TipLabel>
              <TextInput
                style={styles.input}
                value={value.aiSlPoints}
                editable={!disabled}
                onChangeText={(aiSlPoints) => onChange({ ...value, aiSlPoints })}
                keyboardType="decimal-pad"
                placeholder="5"
                placeholderTextColor={colors.quiet}
              />
              <TipLabel k="lgAiScore" style={styles.label}>Min Fusion score (1–10)</TipLabel>
              <TextInput
                style={styles.input}
                value={value.aiMinScore}
                editable={!disabled}
                onChangeText={(aiMinScore) => onChange({ ...value, aiMinScore })}
                keyboardType="decimal-pad"
                placeholder="5"
                placeholderTextColor={colors.quiet}
              />
              <Text style={styles.hint}>
                After the early exit, while price is between the original SL and the exit level, it re-enters early when
                your Fusion agent agrees (score +{value.aiMinScore || '5'} or more for BUY, −{value.aiMinScore || '5'} or
                less for SELL, from the last 10 minutes) and price has bounced 10 pips (1.0 on XAUUSD) from its worst
                point. Example BUY 4000, SL 3990, exit 3997: price falls to 3990.5, turns up, Fusion says BUY → re-entry at
                3991.5 with SL {(3991.5 - (Number.parseFloat(value.aiSlPoints) || 5)).toFixed(1)}. This trade is not
                closed early at the exit level; it ends at its own SL or TP. The SL is measured from the
                real fill price and checked on the broker. It must be at least twice the spread, otherwise the re-entry
                waits. Needs the Fusion agent on, with this symbol in its list.
              </Text>
            </>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrap: {
      gap: 4,
      marginTop: 8,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.line,
    },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    switchText: { flex: 1, minWidth: 0, marginRight: 8 },
    switchLabel: { color: theme.text, fontSize: 13, flexShrink: 1, marginRight: 8 },
    label: { color: theme.muted, fontSize: 11, marginTop: 6 },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: theme.text,
      backgroundColor: theme.bg,
      fontSize: 14,
    },
    hint: { color: theme.muted, fontSize: 11, lineHeight: 16, marginTop: 6 },
    modeRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
    modeBtn: { flex: 1, borderWidth: 1, borderColor: theme.line, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
    modeBtnOn: { borderColor: theme.accent, backgroundColor: theme.accentDim },
    modeText: { color: theme.muted, fontSize: 12, fontWeight: '600' },
    modeTextOn: { color: theme.text },
  });
}
