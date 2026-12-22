import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import { useAppTheme } from '@/context/AppThemeContext';

/** Ready colours, all readable on the dark and the light theme. */
const SWATCHES = [
  '#78d7ae', '#2fbf71', '#3ccf9e', '#70c8d8', '#3aa0e8', '#5b7cf0', '#8b6cf0', '#b65ee8',
  '#e05fb0', '#ec5f7a', '#e8604c', '#f08a3c', '#e8b03c', '#d3bd85', '#a3c43c', '#8e9aaf',
];

/** Lightness range of the shade bar: lighter is unreadable on the light theme, darker on the dark one. */
const L_MIN = 35;
const L_MAX = 70;
const SATURATION = 68;
const HUE_STEPS = 36;
const SHADE_STEPS = 18;
const HEX = /^#[0-9a-f]{6}$/i;

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`;
}

function hexToHsl(hex: string): { h: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = ((max + min) / 2) * 100;
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, l };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A bar of colour cells: touch or drag along it to pick a point (0..1); the pick is applied on release. */
function Bar({ colors, at, onMove, onDone, label }: {
  colors: string[]; at: number; onMove: (ratio: number) => void; onDone: () => void; label: string;
}) {
  const theme = useAppTheme().colors;
  const [width, setWidth] = useState(0);
  const move = (event: GestureResponderEvent) => {
    if (width) onMove(clamp(event.nativeEvent.locationX / width, 0, 1));
  };
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="adjustable"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={move}
      onResponderMove={move}
      onResponderRelease={onDone}
      style={[styles.bar, { borderColor: theme.line }]}
    >
      <View style={styles.cells} pointerEvents="none">
        {colors.map((color, i) => <View key={i} style={[styles.cell, { backgroundColor: color }]} />)}
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: `${at * 100}%`, borderColor: theme.text }]} />
    </View>
  );
}

/**
 * Theme accent: ready colours, a colour bar and a shade bar (kept readable on both themes), and a hex box under
 * Advanced. `null` = the preset's own colour.
 */
export function AccentColorPicker({ value, onChange, disabled }: {
  value: string | null; onChange: (hex: string | null) => void; disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  const start = hexToHsl(value && HEX.test(value) ? value : colors.accent);
  const [hue, setHue] = useState(start.h);
  const [light, setLight] = useState(clamp(start.l, L_MIN, L_MAX));
  const [advanced, setAdvanced] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const picked = hslToHex(hue, SATURATION, light);

  useEffect(() => {
    setDraft(value ?? '');
    if (value && HEX.test(value)) {
      const next = hexToHsl(value);
      setHue(next.h);
      setLight(clamp(next.l, L_MIN, L_MAX));
    }
  }, [value]);

  const hues = Array.from({ length: HUE_STEPS }, (_, i) => hslToHex((360 * i) / HUE_STEPS, SATURATION, 55));
  const shades = Array.from({ length: SHADE_STEPS }, (_, i) => hslToHex(hue, SATURATION, L_MIN + ((L_MAX - L_MIN) * i) / (SHADE_STEPS - 1)));
  const current = (value ?? '').toLowerCase();

  return (
    <View style={styles.wrap}>
      <View style={styles.grid}>
        {SWATCHES.map((swatch) => {
          const on = swatch === current;
          return (
            <Pressable
              key={swatch}
              accessibilityRole="button"
              accessibilityLabel={`Accent ${swatch}`}
              accessibilityState={{ selected: on }}
              disabled={disabled}
              onPress={() => onChange(swatch)}
              style={[styles.swatchRing, { borderColor: on ? colors.text : 'transparent' }]}
            >
              <View style={[styles.swatch, { backgroundColor: swatch }]} />
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: colors.muted }]}>Colour</Text>
      <Bar label="Colour" colors={hues} at={hue / 360} onMove={(r) => setHue(Math.min(359, r * 360))} onDone={() => onChange(picked)} />
      <Text style={[styles.label, { color: colors.muted }]}>Shade</Text>
      <Bar
        label="Shade" colors={shades} at={(light - L_MIN) / (L_MAX - L_MIN)}
        onMove={(r) => setLight(L_MIN + r * (L_MAX - L_MIN))} onDone={() => onChange(picked)}
      />

      <View style={styles.previewRow}>
        <View style={[styles.preview, { backgroundColor: picked }]} />
        <Text style={[styles.hex, { color: colors.text }]}>{picked.toUpperCase()}</Text>
        <View style={styles.flex} />
        {value ? <PrimaryButton label="Theme colour" variant="ghost" onPress={() => onChange(null)} disabled={disabled} /> : null}
      </View>

      <Pressable accessibilityRole="button" onPress={() => setAdvanced((on) => !on)}>
        <Text style={[styles.advanced, { color: colors.accent }]}>{advanced ? '▾' : '▸'} Advanced: hex code</Text>
      </Pressable>
      {advanced ? (
        <View style={styles.hexRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="#78d7ae"
            placeholderTextColor={colors.quiet}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { borderColor: colors.line, color: colors.text, backgroundColor: colors.bg }]}
          />
          <PrimaryButton
            label="Apply" variant="mint" disabled={disabled || !HEX.test(draft.trim())}
            onPress={() => onChange(draft.trim().toLowerCase())}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginTop: 6 },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  swatchRing: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, marginBottom: -4 },
  bar: { height: 30, borderRadius: 15, borderWidth: 1, overflow: 'hidden', justifyContent: 'center' },
  cells: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row' },
  cell: { flex: 1 },
  thumb: { position: 'absolute', width: 22, height: 22, marginLeft: -11, borderRadius: 11, borderWidth: 3, backgroundColor: 'transparent' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  preview: { width: 30, height: 30, borderRadius: 15 },
  hex: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  advanced: { fontSize: 12, fontWeight: '700' },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
});
