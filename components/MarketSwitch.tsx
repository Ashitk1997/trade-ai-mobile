import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/context/AppThemeContext';
import { setMarket, useMarket, useMarketMode, type Market } from '@/lib/market-choice';
import { usePlanAccess } from '@/lib/plan-access';

const OPTIONS: Array<{ id: Market; label: string }> = [
  { id: 'forex', label: 'Forex' },
  { id: 'india', label: 'India' },
];

/**
 * Forex | India at the top of the Positions, Auto and Strategy tabs; the choice is the same on all three. Only with
 * both plans (useMarketMode). India strategy alerts outside the plan show a lock; the India screen offers the plan.
 * `alerts`: the tab shows India strategy alerts (their own plan feature) instead of India auto trade.
 */
export function MarketSwitch({ alerts = false }: { alerts?: boolean }) {
  const { colors } = useAppTheme();
  const access = usePlanAccess();
  const mode = useMarketMode();
  const market = useMarket();
  if (mode !== 'both') return null;
  const indiaLocked = alerts ? !access.allows('india_candlestick') : access.indiaLocked;

  return (
    <View style={[styles.track, { backgroundColor: colors.panel, borderColor: colors.line }]} accessibilityRole="tablist">
      {OPTIONS.map((option) => {
        const on = option.id === market;
        const locked = option.id === 'india' && indiaLocked;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={locked ? `${option.label}, not in your plan` : option.label}
            onPress={() => setMarket(option.id)}
            style={[styles.option, on && { backgroundColor: colors.accentDim, borderColor: colors.accent }]}
          >
            <Text style={[styles.label, { color: on ? colors.accent : colors.muted }]}>{option.label}</Text>
            {locked ? (
              <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} tintColor={on ? colors.accent : colors.muted} size={11} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1, gap: 3 },
  option: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingVertical: 8, borderRadius: 9, borderWidth: 1, borderColor: 'transparent',
  },
  label: { fontSize: 13, fontWeight: '800', letterSpacing: 0.3 },
});
