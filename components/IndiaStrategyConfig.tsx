import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { IchimokuFields, ichimokuValid } from '@/components/IchimokuFields';
import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { fvgFromIndia } from '@/lib/fvg-options';
import { fromOptions, stopValid, toOptions } from '@/lib/ichimoku-options';
import { SlTrailField, slTrailBuiltIn } from '@/components/SlTrailField';
import { IndiaTrailFields, trailChange, trailInputOf, trailValid } from '@/components/IndiaTrailFields';
import { StopField } from '@/components/StopField';
import { TargetField } from '@/components/TargetField';
import { FvgFields } from '@/components/FvgFields';
import type { IndiaDeployment, IndiaStrategy } from '@/lib/india-auto-trade';
import { lotStep } from '@/lib/india-index-picks';

/** Settings of one added strategy. An open trade keeps the settings it started with. */
export function IndiaStrategyConfig({ row, strategy, liveMaxLots, busy, onSave, onClose }: {
  row: IndiaDeployment; strategy?: IndiaStrategy; liveMaxLots?: number;
  busy: boolean; onSave: (body: Record<string, unknown>) => Promise<boolean>; onClose: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const step = lotStep(strategy ?? {});
  const [lots, setLots] = useState(String(row.lots));
  const [buffer, setBuffer] = useState(String(row.slBufferPoints));
  const [options, setOptions] = useState(() => fromOptions(row));
  const [targetR, setTargetR] = useState(row.targetR ?? 0);
  const [stop, setStop] = useState(row.stopPoints ? String(row.stopPoints) : '');
  const [fvg, setFvg] = useState(() => fvgFromIndia(row));
  const [slTrail, setSlTrail] = useState(Boolean(row.slTrail));
  const [trail, setTrail] = useState(() => trailInputOf(row));
  const valid = /^[1-9]\d*$/.test(lots.trim()) && Number(lots) % step === 0
    && (strategy?.noSlBuffer || /^\d+(\.\d+)?$/.test(buffer.trim()))
    && (!strategy?.configurable || ichimokuValid(options))
    && stopValid(stop)
    && (strategy?.noTrail || trailValid(trail));

  async function save() {
    const saved = await onSave({
      lots: Number(lots),
      ...(strategy?.noSlBuffer ? {} : { slBufferPoints: Number(buffer) }),
      ...(strategy?.configurable ? toOptions(options) : {}),
      ...(strategy?.fvgEntries ? fvg : {}),
      ...(strategy && !strategy.fixedTarget ? { targetR, stopPoints: Number(stop) || 0 } : {}),
      ...(slTrailBuiltIn(row.strategyId) ? {} : { slTrail }),
      ...(strategy?.noTrail ? {} : trailChange(row, trail)),
    });
    if (saved) onClose();
  }

  const field = (label: string, value: string, change: (next: string) => void, keyboardType: 'number-pad' | 'decimal-pad') => (
    <View style={styles.half}>
      <Text style={styles.muted}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} keyboardType={keyboardType} value={value} onChangeText={change} />
    </View>
  );

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        {field(step > 1 ? `Lots (${step}, ${2 * step}, ${3 * step}…)` : 'Lots', lots, setLots, 'number-pad')}
        {strategy?.noSlBuffer ? null : field('SL buffer (index points)', buffer, setBuffer, 'decimal-pad')}
      </View>
      {liveMaxLots !== undefined && Number(lots) > liveMaxLots
        ? <Text style={styles.warn}>Live trading is limited to {liveMaxLots} lots. Raise it under Live trading.</Text> : null}
      {strategy && !strategy.fixedTarget ? <StopField value={stop} onChange={setStop} targetR={targetR} /> : null}
      {stop ? <Text style={styles.muted}>The SL buffer is not used with your own SL.</Text> : null}
      {strategy && !strategy.fixedTarget ? <TargetField value={targetR} onChange={setTargetR} /> : null}
      {trail.on && trail.removeTarget ? <Text style={styles.muted}>The target is not used: the trailing SL (R) below removes it.</Text> : null}
      <SlTrailField
        value={slTrail} onChange={setSlTrail} minLot="1 lot" builtIn={slTrailBuiltIn(row.strategyId)}
        note="With one target, TP1 is halfway to it; without a target it is 1:1."
      />
      {strategy?.noTrail ? null : <IndiaTrailFields value={trail} onChange={setTrail} />}
      {strategy?.configurable ? <IchimokuFields value={options} onChange={setOptions} options /> : null}
        {strategy?.fvgEntries ? <FvgFields value={fvg} onChange={setFvg} /> : null}
      <Text style={styles.muted}>Used from the next trade. An open trade keeps its old settings.</Text>
      {valid ? null : <Text style={styles.warn}>Check the fields.</Text>}
      <View style={styles.row}>
        <PrimaryButton label="Cancel" variant="ghost" onPress={onClose} disabled={busy} fill />
        <PrimaryButton label="Save" onPress={() => void save()} loading={busy} disabled={busy || !valid} fill />
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    box: { gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
    row: { flexDirection: 'row', gap: 10 },
    half: { flex: 1, gap: 6, justifyContent: 'flex-end' },
    muted: { color: colors.muted, fontSize: 12 },
    warn: { color: colors.danger, fontSize: 12 },
    input: {
      minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12,
      color: colors.text, backgroundColor: colors.bg, fontSize: 14,
    },
  });
}
