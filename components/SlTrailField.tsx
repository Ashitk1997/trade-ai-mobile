import { StyleSheet, Switch, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

/** Strategies whose own rules already do this, so the switch would change nothing. */
const BUILT_IN = new Set(['PDH_PDL_MID_SWEEP', 'OPENING_RANGE_RETEST']);
export const slTrailBuiltIn = (strategyId?: string) => BUILT_IN.has(strategyId ?? '');

/** On/Off of the SL trail: at TP1 half of the lot is closed and the SL of the rest moves to the entry. */
export function SlTrailField({ value, onChange, minLot, builtIn = false, note }: {
  value: boolean; onChange: (value: boolean) => void;
  /** The lot that cannot be halved, in words: "0.01 lot" or "1 lot". */
  minLot: string; builtIn?: boolean; note?: string;
}) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title}>SL trail at TP1</Text>
        <Text style={styles.muted}>
          {builtIn ? 'Always on for this strategy: its own rules close half at TP1 and move the SL to the entry.'
            : `At TP1 50% of the lot closes and the SL of the rest moves to the entry. ${minLot} cannot be halved: it is held and only its SL moves.${note ? ` ${note}` : ''}`}
        </Text>
      </View>
      <Switch
        accessibilityLabel="SL trail at TP1" value={builtIn || value} disabled={builtIn} onValueChange={onChange}
        trackColor={{ true: colors.accentDim, false: colors.line }} thumbColor={builtIn || value ? colors.accent : colors.muted}
      />
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    text: { flex: 1, gap: 4 },
    title: { color: colors.text, fontSize: 14, fontWeight: '600' },
    muted: { color: colors.muted, fontSize: 12 },
  });
}
