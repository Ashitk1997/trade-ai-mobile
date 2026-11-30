import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/context/AppThemeContext';
import { useNotificationUnread } from '@/context/NotificationUnreadContext';

export function NotificationsBell() {
  const { colors } = useAppTheme();
  const { unread, refreshUnread } = useNotificationUnread();

  useFocusEffect(
    useCallback(() => {
      void refreshUnread();
    }, [refreshUnread]),
  );

  return (
    <Pressable
      accessibilityLabel="Notifications"
      onPress={() => router.push('/(menu)/notifications')}
      style={styles.btn}
    >
      <SymbolView name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} tintColor={colors.text} size={22} />
      {unread > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.danger }]}>
          <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 42, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
});