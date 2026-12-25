import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { candleTime, rupees, type StockChart } from '@/lib/india-stocks';

const HEIGHT = 200;
const BARS = 70;
const CONVERSION = '#3987e5';
const BASE = '#d97a1f';

/** The last candles with the Ichimoku cloud. Touch a candle to read it. Drawn with plain views (no SVG library). */
export function IndiaStockChart({ chart }: { chart: StockChart }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const candles = chart.candles.slice(-BARS);
  if (!candles.length) return <Text style={styles.text}>No candles yet.</Text>;
  const values = candles.flatMap((c) => [c.high, c.low, c.cloudA, c.cloudB]).filter((v): v is number => v !== null);
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const y = (value: number) => (1 - (value - low) / span) * HEIGHT;
  const step = width / candles.length;
  const shown = candles[Math.min(picked ?? candles.length - 1, candles.length - 1)];
  const signals = new Map(chart.signals.map((s) => [s.barTime, s.side]));
  const pick = (x: number) => { if (step) setPicked(Math.max(0, Math.min(candles.length - 1, Math.floor(x / step)))); };
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{candleTime(shown.time, chart.timeframe)} · O {shown.open} H {shown.high} L {shown.low} C {shown.close}</Text>
      <View
        style={styles.plot} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessibilityLabel={`${chart.symbol}: last ${candles.length} candles, last close ${candles[candles.length - 1].close}`}
        onStartShouldSetResponder={() => true} onResponderGrant={(event) => pick(event.nativeEvent.locationX)}
      >
        {width ? candles.map((c, i) => {
          const color = c.close >= c.open ? colors.accent : colors.danger;
          const left = i * step;
          const side = signals.get(c.time);
          return (
            <View key={c.time} style={[styles.column, { left, width: step }]} pointerEvents="none">
              {c.cloudA === null || c.cloudB === null ? null : (
                <View style={[styles.cloud, {
                  top: y(Math.max(c.cloudA, c.cloudB)), height: Math.max(1, Math.abs(y(c.cloudA) - y(c.cloudB))),
                  backgroundColor: c.cloudA >= c.cloudB ? colors.accent : colors.danger,
                }]} />
              )}
              <View style={{ position: 'absolute', left: step / 2 - 0.5, width: 1, top: y(c.high), height: Math.max(1, y(c.low) - y(c.high)), backgroundColor: color }} />
              <View style={{ position: 'absolute', left: step * 0.2, width: step * 0.6, top: y(Math.max(c.open, c.close)), height: Math.max(1, Math.abs(y(c.open) - y(c.close))), backgroundColor: color }} />
              {c.conversion === null ? null : <View style={[styles.dash, { top: y(c.conversion) - 1, backgroundColor: CONVERSION }]} />}
              {c.base === null ? null : <View style={[styles.dash, { top: y(c.base) - 1, backgroundColor: BASE }]} />}
              {side ? <Text style={[styles.mark, side === 'BUY' ? { top: Math.min(HEIGHT - 14, y(c.low) + 2) } : { top: Math.max(0, y(c.high) - 14) }]}>{side === 'BUY' ? '▲' : '▼'}</Text> : null}
              {picked === i ? <View style={styles.cross} /> : null}
            </View>
          );
        }) : null}
      </View>
      <View style={styles.legend}>
        <View style={styles.key}><View style={[styles.swatch, { backgroundColor: CONVERSION }]} /><Text style={styles.text}>Conversion {rupees(shown.conversion ?? undefined)}</Text></View>
        <View style={styles.key}><View style={[styles.swatch, { backgroundColor: BASE }]} /><Text style={styles.text}>Base {rupees(shown.base ?? undefined)}</Text></View>
        <Text style={styles.text}>
          Cloud {shown.cloudA === null || shown.cloudB === null ? '—' : `${rupees(Math.min(shown.cloudA, shown.cloudB))} – ${rupees(Math.max(shown.cloudA, shown.cloudB))}`}
        </Text>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  box: { gap: 8, marginTop: 10 },
  plot: { height: HEIGHT, overflow: 'hidden' },
  column: { position: 'absolute', top: 0, bottom: 0 },
  cloud: { position: 'absolute', left: 0, right: 0, opacity: 0.18 },
  dash: { position: 'absolute', left: 0, right: 0, height: 2 },
  mark: { position: 'absolute', left: -6, width: 20, textAlign: 'center', fontSize: 11, color: colors.text },
  cross: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: colors.muted },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 12, height: 3, borderRadius: 2 },
  text: { color: colors.muted, fontSize: 11 },
});
