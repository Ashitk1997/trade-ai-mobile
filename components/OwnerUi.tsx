import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

/** Small building blocks shared by the owner (super admin) screens. */

export function MetricGrid({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.grid}>{children}</View>;
}

export function Metric({ label, value, hint, warn }: { label: string; value: string | number; hint?: string; warn?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <View style={[styles.metric, warn && { borderColor: colors.danger }]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, warn && { color: colors.danger }]}>{value}</Text>
      {hint ? <Text style={styles.metricHint}>{hint}</Text> : null}
    </View>
  );
}

export function Fact({ label, children, warn }: { label: string; children: React.ReactNode; warn?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, warn && { color: colors.danger }]}>{children}</Text>
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  const styles = useThemedStyles(createStyles);
  return <Text style={styles.section}>{children}</Text>;
}

export function Field(props: TextInputProps & { label?: string }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { label, style, ...rest } = props;
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.factLabel}>{label}</Text> : null}
      <TextInput placeholderTextColor={colors.quiet} style={[styles.field, style]} {...rest} />
    </View>
  );
}

/** A row of choice chips (single select). */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value || '_all'}
            onPress={() => onChange(o.value)}
            style={[styles.chip, on && { borderColor: colors.accent, backgroundColor: colors.accentDim }]}
          >
            <Text style={[styles.chipText, on && { color: colors.accent }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.toggle, disabled && { opacity: 0.5 }]}>
      <View style={[styles.box, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
        {on ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <Text style={styles.toggleText}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ text, tone }: { text: string; tone: 'ok' | 'error' }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  return <Text style={[styles.notice, { color: tone === 'ok' ? colors.accent : colors.danger }]}>{text}</Text>;
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    metric: { flexBasis: '47%', flexGrow: 1, padding: 12, borderWidth: 1, borderColor: theme.line, borderRadius: 10, backgroundColor: theme.panel, gap: 3 },
    metricLabel: { color: theme.quiet, fontSize: 10, letterSpacing: 0.6, textTransform: 'uppercase' },
    metricValue: { color: theme.text, fontSize: 19, fontWeight: '700' },
    metricHint: { color: theme.muted, fontSize: 11, lineHeight: 15 },
    fact: { gap: 2 },
    factLabel: { color: theme.quiet, fontSize: 11 },
    factValue: { color: theme.text, fontSize: 13, lineHeight: 18 },
    section: { color: theme.text, fontSize: 14, fontWeight: '700', marginTop: 4 },
    fieldWrap: { gap: 4, flexGrow: 1 },
    field: { minHeight: 42, borderWidth: 1, borderColor: theme.line, borderRadius: 8, paddingHorizontal: 10, color: theme.text, backgroundColor: theme.bg, fontSize: 14 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: theme.line },
    chipText: { color: theme.muted, fontSize: 12, fontWeight: '600' },
    toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
    box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: theme.line, alignItems: 'center', justifyContent: 'center' },
    tick: { color: theme.bg, fontSize: 13, fontWeight: '800' },
    toggleText: { color: theme.text, fontSize: 13, flexShrink: 1 },
    notice: { fontSize: 13, lineHeight: 18 },
  });
}
