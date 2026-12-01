import { useEffect } from 'react';

import { useAuth } from '@/context/AuthContext';
import { useNotificationListeners } from '@/hooks/useNotificationListeners';
import { BACKGROUND_NOTIFICATION_TASK } from '@/lib/background-notification-task';
import { notificationsNativeAvailable } from '@/lib/notifications-native';
import { ensurePushNotificationHandler, registerFcmPushToken } from '@/lib/push-notifications';

export function PushNotificationBootstrap() {
  const { token } = useAuth();
  useNotificationListeners();

  useEffect(() => {
    if (!notificationsNativeAvailable()) return;
    ensurePushNotificationHandler();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    void Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!token || !notificationsNativeAvailable()) return;
    void registerFcmPushToken(token).catch(() => undefined);
  }, [token]);

  return null;
}