import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { NexusAnimatedLogo } from '@/components/NexusAnimatedLogo';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

import { useAppTheme } from '@/context/AppThemeContext';

/** Shown while fonts load — matches native splash (evergreen theme). */
export function BrandedBootScreen() {
  const styles = useThemedStyles(createStyles);

  const { colors } = useAppTheme();

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <NexusAnimatedLogo size={88} />
      <Text style={[styles.brand, { color: colors.accent }]}>TRADE NEXUS AI</Text>
      <Text style={[styles.sub, { color: colors.muted }]}>TradeAI Pro</Text>
      <ActivityIndicator color={colors.accent} style={styles.spinner} />
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: theme.bg,
  },
  brand: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 2.5,
  },
  sub: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '600',
  },
  spinner: { marginTop: 28 },
  });
}
