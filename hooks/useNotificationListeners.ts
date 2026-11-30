import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { openPushHref } from '@/lib/push-navigation';
import { textFromPushNotification, ttsFromPushNotification } from '@/lib/push-notification-text';
import { speakPushNotification } from '@/lib/notification-voice';

export function useNotificationListeners(): void {
  useEffect(() => {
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