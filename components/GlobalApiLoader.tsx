import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { ApiLoaderCenter } from '@/components/NexusAnimatedLogo';
import { setApiLoaderHandlers } from '@/lib/api-loader';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';


export function GlobalApiLoader() {
  const styles = useThemedStyles(createStyles);

  const [active, setActive] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setApiLoaderHandlers({ onPendingChange: setActive });
    return () => setApiLoaderHandlers({});
  }, []);

  useEffect(() => {
    Animated.timing(fade, {
      toValue: active ? 1 : 0,
      duration: active ? 260 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [active, fade]);

  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      style={[styles.overlay, { opacity: fade }]}
      accessibilityLabel={active ? 'Loading' : undefined}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'yes' : 'no-hide-descendants'}
    >
      <View style={styles.backdrop} />
      <Animated.View
        style={[
          styles.centerWrap,
          {
            transform: [
              {
                scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
              },
            ],
          },
        ]}
      >
        <ApiLoaderCenter />
      </Animated.View>
    </Animated.View>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(16, 20, 19, 0.72)',
  },
  centerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  });
}
