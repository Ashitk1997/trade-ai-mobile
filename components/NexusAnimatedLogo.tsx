import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

export function NexusAnimatedLogo({ size = 38 }: { size?: number }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const accent = colors.mint;

  const orbit = useSharedValue(0);
  const glow = useSharedValue(0);
  const barA = useSharedValue(0.85);
  const barB = useSharedValue(0.7);
  const barC = useSharedValue(1);

  useEffect(() => {
    orbit.value = withRepeat(withTiming(360, { duration: 2400, easing: Easing.linear }), -1);
    glow.value = withRepeat(
      withSequence(withTiming(1, { duration: 900 }), withTiming(0.35, { duration: 900 })),
      -1,
      true,
    );
    const pulse = (sv: typeof barA, delay: number) => {
      setTimeout(() => {
        sv.value = withRepeat(
          withSequence(withTiming(1, { duration: 420 }), withTiming(0.72, { duration: 420 })),
          -1,
          true,
        );
      }, delay);
    };
    pulse(barA, 0);
    pulse(barB, 120);
    pulse(barC, 240);
  }, [barA, barB, barC, glow, orbit]);

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${orbit.value}deg` }],
  }));

  const frameStyle = useAnimatedStyle(() => ({
    borderColor: glow.value > 0.6 ? accent : '#3b5648',
    shadowOpacity: 0.25 + glow.value * 0.35,
  }));

  const b1 = useAnimatedStyle(() => ({
    height: size * 0.18 * barA.value,
    opacity: 0.45 + barA.value * 0.55,
  }));
  const b2 = useAnimatedStyle(() => ({
    height: size * 0.24 * barB.value,
    opacity: 0.45 + barB.value * 0.55,
  }));
  const b3 = useAnimatedStyle(() => ({
    height: size * 0.2 * barC.value,
    opacity: 0.45 + barC.value * 0.55,
  }));

  const pad = size * 0.12;
  const inner = size - pad * 2;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View style={[styles.frame, { width: size, height: size, borderRadius: size * 0.22 }, frameStyle]}>
        <Animated.View
          style={[
            styles.orbit,
            { width: inner * 0.72, height: inner * 0.72, borderRadius: inner * 0.36 },
            orbitStyle,
          ]}
        />
        <View style={styles.bars}>
          <Animated.View style={[styles.bar, { width: size * 0.08, borderRadius: 2 }, b1]} />
          <Animated.View style={[styles.bar, { width: size * 0.08, borderRadius: 2, backgroundColor: '#6a8f7a' }, b2]} />
          <Animated.View style={[styles.bar, { width: size * 0.08, borderRadius: 2 }, b3]} />
        </View>
        <View style={[styles.trend, { width: inner * 0.62 }]}>
          <View style={styles.trendSeg} />
          <View style={[styles.trendSeg, styles.trendUp]} />
          <View style={[styles.trendSeg, styles.trendUpMore]} />
        </View>
        <View style={[styles.node, { width: size * 0.12, height: size * 0.12, borderRadius: size * 0.06 }]} />
      </Animated.View>
    </View>
  );
}

export function ApiLoaderCenter() {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.centerCard}>
      <NexusAnimatedLogo size={56} />
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrap: { alignItems: 'center', justifyContent: 'center' },
    frame: {
      backgroundColor: theme.panel,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'flex-end',
      overflow: 'hidden',
      shadowColor: theme.mint,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 0 },
      elevation: 4,
    },
    orbit: {
      position: 'absolute',
      top: '18%',
      borderWidth: 1,
      borderColor: `${theme.mint}33`,
      borderStyle: 'dashed',
    },
    bars: {
      position: 'absolute',
      left: '22%',
      bottom: '28%',
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 3,
      height: '38%',
    },
    bar: { backgroundColor: theme.mint, minHeight: 4 },
    trend: {
      position: 'absolute',
      right: '14%',
      top: '30%',
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 2,
      opacity: 0.9,
    },
    trendSeg: { width: 3, height: 6, borderRadius: 2, backgroundColor: '#526b59' },
    trendUp: { height: 10, backgroundColor: '#6a8f7a' },
    trendUpMore: { height: 14, backgroundColor: theme.mint },
    node: {
      position: 'absolute',
      right: '18%',
      top: '28%',
      backgroundColor: theme.mint,
    },
    centerCard: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 18,
      paddingHorizontal: 20,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.line,
      backgroundColor: theme.panel,
      shadowColor: '#000',
      shadowOpacity: 0.45,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      elevation: 12,
    },
  });
}