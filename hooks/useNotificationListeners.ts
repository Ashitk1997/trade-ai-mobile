import { useEffect } from 'react';

import { notificationsNativeAvailable } from '@/lib/notifications-native';
import { openPushHref } from '@/lib/push-navigation';
import { textFromPushNotification, ttsFromPushNotification } from '@/lib/push-notification-text';
import { speakPushNotification } from '@/lib/notification-voice';
import { ensurePushNotificationHandler } from '@/lib/push-notifications';

export function useNotificationListeners(): void {
  useEffect(() => {
    if (!notificationsNativeAvailable()) return;
    ensurePushNotificationHandler();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    const subReceive = Notifications.addNotificationReceivedListener((notification) => {
      const { title, body } = textFromPushNotification(notification);
      speakPushNotification(title, body, ttsFromPushNotification(notification));
    });
    const subResponse = Notifications.addNotificationResponseReceivedListener((response) => {
      const href = response.notification.request.content.data?.href;
      openPushHref(typeof href === 'string' ? href : undefined);
    });
    return () => {
      subReceive.remove();
      subResponse.remove();
    };
  }, []);
}