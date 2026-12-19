import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppLanguage } from '@/context/AppLanguageContext';
import { RISK_DISCLOSURE } from '@/lib/risk-disclosure';

/** Pixels per second the text moves. */
const SPEED = 45;
const AMBER = '#e7b66c';

/**
 * SEBI risk disclosure moving right to left at the top of every screen. Tap to pause or go on.
 * With reduce motion on, the text stays still and scrolls by hand.
 */
export function RiskTicker({ topInset = 0 }: { topInset?: number }) {
  const { lang } = useAppLanguage();
  const { label, items } = RISK_DISCLOSURE[lang] ?? RISK_DISCLOSURE.en;
  const text = items.join('     ◆     ');

  const [windowWidth, setWindowWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  /** Where the text was when paused, so going on starts from there. */
  const at = useRef<number | null>(null);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    at.current = null;
  }, [text]);

  useEffect(() => {
    if (reduceMotion || paused || !windowWidth || !textWidth) return;
    const start = windowWidth;
    const end = -textWidth;
    let stopped = false;
    let anim: Animated.CompositeAnimation | undefined;
    const run = (from: number) => {
      x.setValue(from);
      anim = Animated.timing(x, {
        toValue: end,
        duration: ((from - end) / SPEED) * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      anim.start(({ finished }) => {
        if (finished && !stopped) run(start);
      });
    };
    run(at.current ?? start);
    return () => {
      stopped = true;
      anim?.stop();
      x.stopAnimation((value) => {
        at.current = value;
      });
    };
  }, [reduceMotion, paused, windowWidth, textWidth, x]);

  return (
    <View style={[styles.bar, { paddingTop: topInset }]} accessibilityRole="text" accessibilityLabel={`${label}. ${items.join(' ')}`}>
      <View style={styles.row}>
        <View style={styles.label}>
          <SymbolView name={{ ios: 'exclamationmark.shield', android: 'shield', web: 'shield' }} size={13} tintColor={AMBER} />
          <Text style={styles.labelText}>{label}</Text>
        </View>
        {reduceMotion ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.window}>
            <Text style={styles.text}>{text}</Text>
          </ScrollView>
        ) : (
          <Pressable
            style={styles.window}
            onPress={() => setPaused((value) => !value)}
            onLayout={(event) => setWindowWidth(event.nativeEvent.layout.width)}
            accessibilityHint={paused ? 'Tap to move the text' : 'Tap to stop the text'}
          >
            {/* The scroll view only lets the text keep its full width on one line; it is not scrolled by hand. */}
            <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} pointerEvents="none">
              <Animated.View
                style={{ transform: [{ translateX: x }], opacity: windowWidth && textWidth ? 1 : 0 }}
                onLayout={(event) => setTextWidth(event.nativeEvent.layout.width)}
              >
                <Text style={styles.text} numberOfLines={1}>{text}</Text>
              </Animated.View>
            </ScrollView>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: '#1d1913', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(231,182,108,0.45)' },
  row: { flexDirection: 'row', alignItems: 'stretch', height: 28 },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    backgroundColor: '#2a2217',
    zIndex: 1,
  },
  labelText: { color: AMBER, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.3 },
  window: { flex: 1, overflow: 'hidden', justifyContent: 'center' },
  text: { color: '#f0d3a3', fontSize: 12, lineHeight: 28 },
});
