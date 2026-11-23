import { StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';


type Bar = { close?: number; open?: number };

export function MiniBarChart({ bars, height = 96 }: { bars: Bar[]; height?: number }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const slice = bars.slice(-24);
  if (slice.length === 0) return null;

  const closes = slice.map((b) => b.close ?? 0);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Last {slice.length} candles (close)</Text>
      <View style={[styles.row, { height }]}>
        {slice.map((bar, i) => {
          const c = bar.close ?? min;
          const o = bar.open ?? c;
          const up = c >= o;
          const h = Math.max(6, ((c - min) / span) * (height - 8));
          return (
            <View key={`${bar.close}-${i}`} style={styles.col}>
              <View style={{ flex: 1 }} />
              <View style={[styles.bar, { height: h, backgroundColor: up ? colors.mint : colors.red }]} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  wrap: { gap: 6 },
  label: { color: theme.muted, fontSize: 11 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: 2, minWidth: 4 },
  });
}
