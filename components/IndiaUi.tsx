import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { aboutPremium } from '@/lib/ichimoku-options';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { IndiaTrade } from '@/lib/india-auto-trade';

/** `color` with transparency; theme colors are #rrggbb. Anything else is returned unchanged. */
export function alpha(color: string, amount: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  return color + Math.round(Math.min(1, Math.max(0, amount)) * 255).toString(16).padStart(2, '0');
}

/** A card with a soft accent glow, for the top of the India screens. */
export function HeroCard({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.hero}>
      <View style={styles.heroGlow} pointerEvents="none" />
      {children}
    </View>
  );
}

export function Kicker({ children, live }: { children: string; live?: boolean }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.kicker}>
      {live === undefined ? null : <View style={[styles.dot, live ? styles.dotLive : styles.dotOff]} />}
      <Text style={styles.kickerText}>{children}</Text>
    </View>
  );
}

export function StatTile({ label, value, sub, valueStyle, meter }: {
  label: string; value: string; sub?: string; valueStyle?: StyleProp<TextStyle>; meter?: number;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, valueStyle]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {meter === undefined ? null : (
        <View style={styles.meter}><View style={[styles.meterFill, { width: `${Math.min(100, Math.max(0, meter))}%` }]} /></View>
      )}
      {sub ? <Text style={styles.tileSub}>{sub}</Text> : null}
    </View>
  );
}

export type BadgeTone = 'good' | 'bad' | 'warn' | 'neutral';

export function Badge({ label, tone = 'neutral', style }: { label: string; tone?: BadgeTone; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const color = tone === 'good' ? colors.accent : tone === 'bad' ? colors.danger : tone === 'warn' ? WARN : colors.muted;
  return (
    <View style={[styles.badge, { backgroundColor: alpha(color, tone === 'neutral' ? 0.12 : 0.16) }, style]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function SectionTitle({ title, count, right }: { title: string; count?: number; right?: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionRow}>
      <View style={styles.sectionLeft}>
        <Text style={styles.section}>{title}</Text>
        {count === undefined ? null : <View style={styles.count}><Text style={styles.countText}>{count}</Text></View>}
      </View>
      {right}
    </View>
  );
}

export function EmptyBox({ children }: { children: string }) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.empty}><Text style={styles.emptyText}>{children}</Text></View>;
}

/** Where `value` lies from the stop (0) to the target (1; without a target, 3 times the risk); works for buy and sell setups. */
const place = (t: IndiaTrade, value: number) => Math.min(1, Math.max(0, (value - t.spotStop) / ((t.spotTarget ?? 4 * t.spotEntry - 3 * t.spotStop) - t.spotStop || 1)));

/** The index between stop loss and target, with the entry and, for an open trade, where it is now. */
export function LevelBar({ trade: t }: { trade: IndiaTrade }) {
  const styles = useThemedStyles(createStyles);
  const entry = place(t, t.spotEntry);
  const now = t.status === 'OPEN' && t.lastSpot !== undefined ? place(t, t.lastSpot) : undefined;
  const locked = t.trailStop !== undefined ? place(t, t.trailStop) : t.target1Done ? entry : 0;
  const pct = (value: number) => `${value * 100}%` as const;
  return (
    <View style={styles.levels} accessibilityLabel={`Index from stop loss ${t.spotStop} to target ${t.spotTarget ?? 'none'}`}>
      {/* Above the entry mark; the spacers keep the label inside the bar near either end. */}
      <View style={styles.entryLabel}>
        <View style={{ flex: entry }} />
        <Text style={styles.levelText}>Entry {t.spotEntry}</Text>
        <View style={{ flex: 1 - entry }} />
      </View>
      <View style={styles.track}>
        <View style={[styles.zone, styles.zoneLoss, { left: 0, width: pct(entry) }]} />
        <View style={[styles.zone, styles.zoneProfit, { left: pct(entry), right: 0 }]} />
        {locked > 0 ? <View style={[styles.locked, { width: pct(locked) }]} /> : null}
        {now === undefined ? null : (
          <View
            style={[styles.fill, now >= entry ? styles.fillUp : styles.fillDown, { left: pct(Math.min(entry, now)), width: pct(Math.abs(now - entry)) }]}
          />
        )}
        <View style={[styles.mark, { left: pct(entry) }]} />
        {t.spotTarget1 === undefined ? null : <View style={[styles.mark, styles.markTp1, { left: pct(place(t, t.spotTarget1)) }]} />}
        {now === undefined ? null : <View style={[styles.now, { left: pct(now) }]} />}
      </View>
      <View style={styles.levelLabels}>
        <Text style={styles.levelText}>
          SL {t.trailStop ?? (t.target1Done ? t.spotEntry : t.spotStop)}{t.trailStop !== undefined ? ' (trail)' : t.target1Done ? ' (entry)' : ''}{aboutPremium(t.premiumStop)}
        </Text>
        <Text style={styles.levelText}>{t.spotTarget === undefined ? 'Own exits' : t.trailRemoveTarget ? 'No target' : `TP ${t.spotTarget}${aboutPremium(t.premiumTarget)}`}</Text>
      </View>
    </View>
  );
}

const WARN = '#e7b66c';

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    hero: {
      overflow: 'hidden', padding: 18, gap: 12, borderRadius: 16, borderWidth: 1,
      borderColor: alpha(colors.accent, 0.3), backgroundColor: colors.panel,
    },
    heroGlow: {
      position: 'absolute', top: -90, right: -90, width: 220, height: 220, borderRadius: 110, backgroundColor: alpha(colors.accent, 0.1),
    },
    kicker: {
      alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: 999, borderWidth: 1, borderColor: alpha(colors.accent, 0.35), backgroundColor: alpha(colors.accent, 0.08),
    },
    kickerText: { color: colors.accent, fontSize: 10, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
    dot: { width: 7, height: 7, borderRadius: 4 },
    dotLive: { backgroundColor: colors.accent },
    dotOff: { backgroundColor: colors.danger },
    tile: {
      flexBasis: '47%', flexGrow: 1, gap: 4, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line,
      backgroundColor: alpha(colors.bg, 0.6),
    },
    tileLabel: { color: colors.muted, fontSize: 11, fontWeight: '600' },
    tileValue: { color: colors.text, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
    tileSub: { color: colors.quiet, fontSize: 10 },
    meter: { height: 5, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' },
    meterFill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
    badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    badgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
    sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
    sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    section: { color: colors.text, fontSize: 17, fontWeight: '700' },
    count: { minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentDim },
    countText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
    empty: { padding: 18, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, alignItems: 'center' },
    emptyText: { color: colors.quiet, fontSize: 12, textAlign: 'center' },
    levels: { gap: 4 },
    track: { height: 8, borderRadius: 4, backgroundColor: colors.line, marginVertical: 4 },
    zone: { position: 'absolute', top: 0, bottom: 0 },
    zoneLoss: { backgroundColor: alpha(colors.danger, 0.18), borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
    zoneProfit: { backgroundColor: alpha(colors.accent, 0.18), borderTopRightRadius: 4, borderBottomRightRadius: 4 },
    entryLabel: { flexDirection: 'row' },
    locked: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: alpha(colors.accent, 0.25) },
    fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
    fillUp: { backgroundColor: colors.accent },
    fillDown: { backgroundColor: colors.danger },
    mark: { position: 'absolute', top: -3, width: 2, height: 14, marginLeft: -1, borderRadius: 1, backgroundColor: colors.text },
    markTp1: { backgroundColor: WARN },
    now: {
      position: 'absolute', top: -4, width: 16, height: 16, marginLeft: -8, borderRadius: 8, borderWidth: 3,
      borderColor: colors.text, backgroundColor: colors.panel,
    },
    levelLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
    levelText: { color: colors.quiet, fontSize: 10, fontVariant: ['tabular-nums'] },
  });
}
