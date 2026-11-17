import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buttonLabelText, buttonLayout } from '@/constants/buttons';
import { theme } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';

export function Screen({
  children,
  scroll,
  style,
  refreshing,
  onRefresh,
  safeAreaTop = false,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
  refreshing?: boolean;
  onRefresh?: () => void;
  safeAreaTop?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const isRefreshing = Boolean(refreshing);
  const content = (
    <View style={[styles.screenInner, { backgroundColor: colors.bg, paddingTop: safeAreaTop ? insets.top + 12 : 12, paddingBottom: insets.bottom + 16 }, style]}>
      {isRefreshing ? (
        <View style={styles.refreshRow} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.accent} size="small" />
          <Text style={[styles.refreshLabel, { color: colors.accent }]}>Refreshing…</Text>
        </View>
      ) : null}
      {children}
    </View>
  );
  if (scroll) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.panel}
              progressViewOffset={Platform.OS === 'android' ? insets.top : 0}
            />
          ) : undefined
        }
      >
        {content}
      </ScrollView>
    );
  }
  return <View style={styles.screen}>{content}</View>;
}

export function Eyebrow({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return <Text style={[styles.eyebrow, { color: colors.quiet }]}>{children}</Text>;
}

export function Title({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return <Text style={[styles.title, { color: colors.text }]}>{children}</Text>;
}

export function Hint({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return <Text style={[styles.hint, { color: colors.muted }]}>{children}</Text>;
}

export function Card({ children }: { children: React.ReactNode }) {
  const { colors } = useAppTheme();
  return <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line }]}>{children}</View>;
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  variant = 'mint',
  fill,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'mint' | 'danger' | 'ghost';
  /** Share horizontal space in a row without clipping label padding. */
  fill?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        fill && styles.buttonFill,
        variant === 'mint' && [styles.buttonMint, { backgroundColor: colors.accentDim, borderColor: colors.accent }],
        variant === 'danger' && [styles.buttonDanger, { borderColor: colors.danger }],
        variant === 'ghost' && [styles.buttonGhost, { borderColor: colors.line }],
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && { opacity: 0.85 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={theme.mint} />
      ) : (
            <Text style={[styles.buttonText, { color: colors.text }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function StatusPill({ on, label }: { on: boolean; label?: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.pill, on ? styles.pillOn : styles.pillOff, { backgroundColor: on ? colors.accentDim : colors.bg, borderColor: colors.line }]}>
      <Text style={[styles.pillText, { color: on ? colors.accent : colors.muted }]}>{label ?? (on ? 'Running' : 'Stopped')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  screenInner: { flex: 1, paddingHorizontal: 16, gap: 14 },
  refreshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 6,
    marginBottom: 4,
  },
  refreshLabel: { color: theme.mint, fontSize: 12, fontWeight: '600' },
  eyebrow: {
    color: theme.quiet,
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  title: { color: theme.text, fontSize: 22, fontWeight: '700', marginTop: 4 },
  hint: { color: theme.muted, fontSize: 13, lineHeight: 20 },
  card: {
    backgroundColor: theme.panel,
    borderColor: theme.line,
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    gap: 10,
  },
  button: { ...buttonLayout.primary },
  buttonFill: { flex: 1, minWidth: 0 },
  buttonMint: { backgroundColor: theme.mintDim, borderWidth: 1, borderColor: theme.mint },
  buttonDanger: { backgroundColor: '#3a2522', borderWidth: 1, borderColor: '#8a4a42' },
  buttonGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.line },
  buttonDisabled: { opacity: 0.45 },
  buttonText: buttonLabelText('primary', theme.text),
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: { backgroundColor: '#1c2921', borderWidth: 1, borderColor: '#3d6b52' },
  pillOff: { backgroundColor: '#1a1f1c', borderWidth: 1, borderColor: theme.line },
  pillText: buttonLabelText('small', theme.mint),
});