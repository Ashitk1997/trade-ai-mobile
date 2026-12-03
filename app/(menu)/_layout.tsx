import { Stack, router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { useAppTheme } from '@/context/AppThemeContext';

export default function MenuLayout() {
  const { colors } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: styles.headerTitle,
        headerShadowVisible: false,
        headerBackVisible: false,
        headerLeft: () => (
          <Pressable
            accessibilityLabel="Back to main tabs"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/dashboard'))}
            style={styles.backBtn}
          >
            <SymbolView
              name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
              tintColor={colors.text}
              size={22}
            />
          </Pressable>
        ),
      }}
    >
      <Stack.Screen name="accounts" options={{ title: 'Broker accounts' }} />
      <Stack.Screen name="reports" options={{ title: 'P&L reports' }} />
      <Stack.Screen name="chart" options={{ title: 'Chart snapshot' }} />
      <Stack.Screen name="backtest" options={{ title: 'Quick backtest' }} />
      <Stack.Screen name="plan" options={{ title: 'Subscription' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile & theme' }} />
      <Stack.Screen name="telegram-signals" options={{ title: 'TG group signals' }} />
      <Stack.Screen name="economic-news" options={{ title: 'Economic news' }} />
      <Stack.Screen name="fusion-agent" options={{ title: 'Fusion AI Agent' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  headerTitle: { fontSize: 16, fontWeight: '700' },
  backBtn: { width: 44, height: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
});