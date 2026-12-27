import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { alpha } from '@/components/IndiaUi';
import { StopField } from '@/components/StopField';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { defaultTimeframe, type IndexPicks, type PickableStrategy, type StrategyPicks } from '@/lib/india-index-picks';

/** Tick one or more strategies, each with its own timeframe. */
export function IndiaStrategyPicker({ strategies, timeframes, value, onChange }: {
  strategies: PickableStrategy[];
  /** All timeframes, for a strategy without limits. */
  timeframes: number[];
  value: StrategyPicks;
  onChange: (value: StrategyPicks) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const set = (id: string, change: Partial<StrategyPicks[string]>) => onChange({ ...value, [id]: { ...value[id], ...change } });
  const count = strategies.filter((s) => value[s.id]?.on && !s.locked).length;
  return (
    <View style={styles.wrap}>
      <Text style={styles.muted}>Strategies{count ? ` · ${count} selected` : ''}</Text>
      {strategies.map((strategy) => {
        const stored = value[strategy.id] ?? { on: false, timeframe: defaultTimeframe(strategy, timeframes) };
        const pick = strategy.locked ? { ...stored, on: false } : stored;
        const allowed = strategy.timeframes?.length ? strategy.timeframes : timeframes;
        return (
          <View key={strategy.id} style={[styles.block, pick.on && styles.rowOn]}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: pick.on, disabled: Boolean(strategy.locked) }}
              accessibilityLabel={strategy.name} disabled={strategy.locked}
              style={[styles.name, strategy.locked && styles.locked]} onPress={() => set(strategy.id, { on: !pick.on, timeframe: pick.timeframe })}
            >
              <View style={[styles.box, pick.on && styles.boxOn]}>{pick.on ? <Text style={styles.tick}>✓</Text> : null}</View>
              <View style={styles.flex}>
                <Text style={styles.nameText}>
                  {strategy.name}{strategy.side === 'BUY' ? ' (CE)' : strategy.side === 'SELL' ? ' (PE)' : ''}
                </Text>
                {strategy.locked ? <Text style={styles.small}>Not in your plan</Text>
                  : pick.on && strategy.summary ? <Text style={styles.small}>{strategy.summary}</Text> : null}
              </View>
            </Pressable>
            {strategy.locked ? (
              <Pressable
                accessibilityRole="link" accessibilityLabel={`See plans with ${strategy.name}`} style={styles.tfs}
                onPress={() => router.push({ pathname: '/(menu)/plan', params: { feature: strategy.feature ?? '' } })}
              >
                <Text style={styles.link}>See plans →</Text>
              </Pressable>
            ) : null}
            {pick.on ? (
              <View style={styles.tfs}>
                {allowed.map((t) => (
                  <Pressable
                    key={t} accessibilityRole="button" accessibilityState={{ selected: pick.timeframe === t }}
                    accessibilityLabel={`${strategy.name} ${t} min`}
                    style={[styles.tf, pick.timeframe === t && styles.tfOn]} onPress={() => set(strategy.id, { timeframe: t })}
                  >
                    <Text style={[styles.tfText, pick.timeframe === t && styles.tfTextOn]}>{t}m</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {pick.on && strategy.entryUntil?.length ? (
              <View style={styles.tfs}>
                <Text style={[styles.small, styles.untilLabel]}>Entries till</Text>
                {strategy.entryUntil.map((t) => {
                  const on = (pick.until ?? strategy.entryUntil![0]) === t;
                  return (
                    <Pressable
                      key={t} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${strategy.name} entries till ${t}`}
                      style={[styles.tf, on && styles.tfOn]} onPress={() => set(strategy.id, { until: t })}
                    >
                      <Text style={[styles.tfText, on && styles.tfTextOn]}>{t}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
      {count === 0 ? <Text style={styles.warn}>Tick at least one strategy.</Text> : null}
    </View>
  );
}

/** Tick one or more indices, each with its own lots and SL buffer (empty: each strategy's own). */
export function IndiaIndexPicker({ underlyings, value, onChange, withLots, expiryNotes = {}, evenNote = [], byLotsNote = [], stops }: {
  underlyings: string[];
  value: IndexPicks;
  onChange: (value: IndexPicks) => void;
  withLots: boolean;
  /** Per index: which chosen strategies trade there only on expiry day. */
  expiryNotes?: Record<string, string[]>;
  /** Names of chosen strategies that need even lots. */
  evenNote?: string[];
  byLotsNote?: string[];
  /** Auto trade: also an SL for each index, with the chosen target for its note. */
  stops?: { targetR: number };
}) {
  const styles = useThemedStyles(createStyles);
  const set = (underlying: string, change: Partial<IndexPicks[string]>) =>
    onChange({ ...value, [underlying]: { ...value[underlying], ...change } });
  const count = underlyings.filter((u) => value[u]?.on).length;
  return (
    <View style={styles.wrap}>
      <Text style={styles.muted}>Indices{count ? ` · ${count} selected` : ''}</Text>
      {underlyings.map((underlying) => {
        const pick = value[underlying];
        if (!pick) return null;
        return (
          <View key={underlying} style={[styles.row, pick.on && styles.rowOn]}>
            <Pressable
              accessibilityRole="checkbox" accessibilityState={{ checked: pick.on }} accessibilityLabel={underlying}
              style={styles.name} onPress={() => set(underlying, { on: !pick.on })}
            >
              <View style={[styles.box, pick.on && styles.boxOn]}>{pick.on ? <Text style={styles.tick}>✓</Text> : null}</View>
              <View>
                <Text style={styles.nameText}>{underlying}</Text>
                {expiryNotes[underlying]?.length ? <Text style={styles.small}>expiry day only: {expiryNotes[underlying].join(', ')}</Text> : null}
              </View>
            </Pressable>
            {pick.on ? (
              <>
                {withLots ? (
                  <View style={styles.cell}>
                    <Text style={styles.small}>Lots</Text>
                    <TextInput
                      accessibilityLabel={`${underlying} lots`} style={styles.input} keyboardType="number-pad"
                      value={pick.lots} onChangeText={(lots) => set(underlying, { lots })}
                    />
                  </View>
                ) : null}
                <View style={styles.cell}>
                  <Text style={styles.small}>SL buffer</Text>
                  <TextInput
                    accessibilityLabel={`${underlying} SL buffer in index points, empty for each strategy's own`} style={styles.input}
                    keyboardType="decimal-pad" placeholder="Default" placeholderTextColor={styles.small.color}
                    value={pick.buffer} onChangeText={(buffer) => set(underlying, { buffer })}
                  />
                </View>
              </>
            ) : null}
          </View>
        );
      })}
      {stops ? underlyings.filter((u) => value[u]?.on).map((u) => (
        <StopField key={u} label={`${u} SL`} value={value[u].stop ?? ''} onChange={(stop) => set(u, { stop })} targetR={stops.targetR} />
      )) : null}
      {count === 0 ? <Text style={styles.warn}>Tick at least one index.</Text> : null}
      <Text style={styles.small}>
        {"Empty SL buffer: each strategy's own."}{stops ? ' With an SL chosen here the buffer is not used.' : ''}
        {withLots && evenNote.length ? ` ${evenNote.join(', ')} sells half at TP1: odd lots go up by one.` : ''}
        {withLots && byLotsNote.length ? ` ${byLotsNote.join(', ')} sells by lots: 1 lot at the conversion line, 2 lots one by one, 3 or more in thirds.` : ''}
      </Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 8 },
    muted: { color: colors.muted, fontSize: 12 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.line,
    },
    rowOn: { borderColor: alpha(colors.accent, 0.5) },
    name: { flex: 1.2, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
    box: {
      width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center',
    },
    boxOn: { borderColor: colors.accent, backgroundColor: colors.accentDim },
    tick: { color: colors.accent, fontSize: 13, fontWeight: '800' },
    nameText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    small: { color: colors.muted, fontSize: 10 },
    cell: { flex: 1, gap: 3 },
    input: {
      minHeight: 40, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 10,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
    warn: { color: colors.danger, fontSize: 12 },
    block: { gap: 8, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
    flex: { flex: 1, gap: 2 },
    tfs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 32, alignItems: 'center' },
    locked: { opacity: 0.6 },
    link: { color: colors.accent, fontSize: 12, fontWeight: '700' },
    untilLabel: { marginRight: 2 },
    tf: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 17 },
    tfOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
    tfText: { color: colors.muted, fontSize: 12 },
    tfTextOn: { color: colors.accent, fontWeight: '600' },
  });
}
