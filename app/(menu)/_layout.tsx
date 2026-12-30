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
      <Stack.Screen name="invoice" options={{ title: 'Invoice' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile & theme' }} />
      <Stack.Screen name="telegram-auto-trade" options={{ title: 'Telegram auto trade' }} />
      <Stack.Screen name="economic-news" options={{ title: 'Economic news' }} />
      <Stack.Screen name="fusion-agent" options={{ title: 'Fusion AI Agent' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="india-strategies" options={{ title: 'India Index Strategies' }} />
      <Stack.Screen name="india-stocks" options={{ title: 'Nifty 500 watch' }} />
      <Stack.Screen name="india-auto-trade" options={{ title: 'India auto trade' }} />
      <Stack.Screen name="india-positions" options={{ title: 'India positions' }} />
      <Stack.Screen name="india-fusion" options={{ title: 'India Fusion AI' }} />
      <Stack.Screen name="owner" options={{ title: 'Owner dashboard' }} />
      <Stack.Screen name="owner-customers" options={{ title: 'Customers' }} />
      <Stack.Screen name="owner-customer" options={{ title: 'Customer' }} />
      <Stack.Screen name="owner-strategies" options={{ title: 'Strategies' }} />
      <Stack.Screen name="owner-plans" options={{ title: 'Plans & access' }} />
      <Stack.Screen name="owner-payments" options={{ title: 'UPI payments' }} />
      <Stack.Screen name="owner-mrpc" options={{ title: 'MRPC cost' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  headerTitle: { fontSize: 17, fontWeight: '800' },
  backBtn: { width: 44, height: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
});