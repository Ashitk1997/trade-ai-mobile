import 'react-native-reanimated';

import { useFonts } from 'expo-font';
import { DarkTheme, ThemeProvider, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import '@/lib/background-notification-task';

import { AuthGate } from '@/components/AuthGate';
import { BrandedBootScreen } from '@/components/BrandedBootScreen';
import { AuthProvider } from '@/context/AuthContext';
import { AppLanguageProvider } from '@/context/AppLanguageContext';
import { NotificationUnreadProvider } from '@/context/NotificationUnreadContext';
import { PushNotificationBootstrap } from '@/components/PushNotificationBootstrap';
import { RiskTicker } from '@/components/RiskTicker';
import { AppThemeProvider, useAppTheme } from '@/context/AppThemeContext';
import { withLegacyThemeKeys } from '@/constants/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const bootColors = withLegacyThemeKeys({
  bg: '#101413',
  panel: '#141a17',
  line: '#2a342e',
  text: '#e8efea',
  muted: '#8a968f',
  quiet: '#6a756f',
  accent: '#78d7ae',
  accentDim: '#1c2921',
  danger: '#e2a295',
});

const tradeTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: bootColors.bg,
    card: bootColors.panel,
    text: bootColors.text,
    border: bootColors.line,
    primary: bootColors.accent,
  },
};

function ThemedNavigator() {
  const { colors, appearance } = useAppTheme();
  const insets = useSafeAreaInsets();
  /** The risk strip takes the status-bar space, so the screens below must not add it again. */
  const belowTicker = { ...insets, top: 0 };
  const navigationTheme = {
    ...tradeTheme,
    colors: {
      ...tradeTheme.colors,
      background: colors.bg,
      card: colors.panel,
      text: colors.text,
      border: colors.line,
      primary: colors.accent,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        <AuthGate />
        <StatusBar style={appearance === 'light' ? 'dark' : 'light'} />
        <RiskTicker topInset={insets.top} />
        <SafeAreaInsetsContext.Provider value={belowTicker}>
          <Stack>
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="(menu)" options={{ headerShown: false }} />
            <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Info' }} />
          </Stack>
        </SafeAreaInsetsContext.Provider>
      </View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) {
      console.warn('[fonts] SpaceMono failed — continuing without custom font.', error);
      void SplashScreen.hideAsync();
    }
  }, [error]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded && !error) {
    return (
      <SafeAreaProvider>
        <AppThemeProvider>
          <BrandedBootScreen />
        </AppThemeProvider>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppLanguageProvider>
        <NotificationUnreadProvider>
          <AppThemeProvider>
            <PushNotificationBootstrap />
            <ThemedNavigator />
          </AppThemeProvider>
        </NotificationUnreadProvider>
        </AppLanguageProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}