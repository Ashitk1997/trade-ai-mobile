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
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

/** `#rrggbb` with opacity; anything else is returned as it is. */
const tint = (color: string, amount: number) => (/^#[0-9a-f]{6}$/i.test(color)
  ? color + Math.round(Math.min(1, Math.max(0, amount)) * 255).toString(16).padStart(2, '0') : color);

function useUiStyles() {
  return useThemedStyles(createStyles);
}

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
  const styles = useUiStyles();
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
  const styles = useUiStyles();
  const { colors } = useAppTheme();
  return <Text style={[styles.eyebrow, { color: colors.accent }]}>{children}</Text>;
}

export function Title({ children }: { children: string }) {
  const styles = useUiStyles();
  const { colors } = useAppTheme();
  return <Text style={[styles.title, { color: colors.text }]}>{children}</Text>;
}

export function Hint({ children }: { children: React.ReactNode }) {
  const styles = useUiStyles();
  const { colors } = useAppTheme();
  return <Text style={[styles.hint, { color: colors.muted }]}>{children}</Text>;
}

export function Card({ children }: { children: React.ReactNode }) {
  const styles = useUiStyles();
  const { colors } = useAppTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.panel, borderColor: colors.line, borderTopColor: tint(colors.text, 0.12) }]}>
      {children}
    </View>
  );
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
  const styles = useUiStyles();
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        fill && styles.buttonFill,
        variant === 'mint' && [styles.buttonMint, { backgroundColor: colors.accent, borderColor: colors.accent, shadowColor: colors.accent }],
        variant === 'danger' && [styles.buttonDanger, { backgroundColor: tint(colors.danger, 0.12), borderColor: tint(colors.danger, 0.55) }],
        variant === 'ghost' && [styles.buttonGhost, { backgroundColor: tint(colors.text, 0.04), borderColor: colors.line }],
        (disabled || loading) && styles.buttonDisabled,
        pressed && !disabled && { opacity: 0.85, transform: [{ scale: 0.985 }] },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'mint' ? colors.bg : colors.accent} />
      ) : (
        <Text
          style={[styles.buttonText, { color: variant === 'mint' ? colors.bg : variant === 'danger' ? colors.danger : colors.text }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function StatusPill({ on, label }: { on: boolean; label?: string }) {
  const styles = useUiStyles();
  const { colors } = useAppTheme();
  return (
    <View
      style={[styles.pill, on ? styles.pillOn : styles.pillOff, {
        backgroundColor: on ? tint(colors.accent, 0.12) : colors.bg, borderColor: on ? tint(colors.accent, 0.45) : colors.line,
      }]}
    >
      <View style={[styles.pillDot, { backgroundColor: on ? colors.accent : colors.quiet }]} />
      <Text style={[styles.pillText, { color: on ? colors.accent : colors.muted }]}>{label ?? (on ? 'Running' : 'Stopped')}</Text>
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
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
      color: theme.accent,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.4,
      textTransform: 'uppercase',
    },
    title: { color: theme.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
    hint: { color: theme.muted, fontSize: 13, lineHeight: 19 },
    card: {
      backgroundColor: theme.panel,
      borderColor: theme.line,
      borderWidth: 1,
      borderRadius: 16,
      padding: 16,
      gap: 12,
      shadowColor: '#000',
      shadowOpacity: 0.18,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 2,
    },
    button: { ...buttonLayout.primary },
    buttonFill: { flex: 1, minWidth: 0 },
    buttonMint: {
      backgroundColor: theme.accent, borderWidth: 1, borderColor: theme.accent,
      shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
    },
    buttonDanger: { backgroundColor: '#3a2522', borderWidth: 1, borderColor: '#8a4a42' },
    buttonGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.line },
    buttonDisabled: { opacity: 0.45 },
    buttonText: { ...buttonLabelText('primary', theme.text), fontWeight: '700', letterSpacing: 0.2 },
    pillDot: { width: 6, height: 6, borderRadius: 3 },
    pill: {
      flexDirection: 'row',
      gap: 6,
      alignSelf: 'flex-start',
      paddingHorizontal: 12,
      paddingVertical: 6,
      minHeight: 28,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillOn: { backgroundColor: theme.mintDim, borderWidth: 1, borderColor: theme.mint },
    pillOff: { backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.line },
    pillText: buttonLabelText('small', theme.mint),
  });
}