import type { NotificationTaskPayload } from 'expo-notifications';

import { notificationsNativeAvailable } from '@/lib/notifications-native';

/** Must match Notifications.registerTaskAsync — loaded at app startup. */
export const BACKGROUND_NOTIFICATION_TASK = 'BACKGROUND-NOTIFICATION-TASK';

if (notificationsNativeAvailable()) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications') as typeof import('expo-notifications');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const TaskManager = require('expo-task-manager') as typeof import('expo-task-manager');
  const { textFromTaskPayload, ttsFromTaskPayload } = require('@/lib/push-notification-text') as typeof import('@/lib/push-notification-text');
  const { speakPushNotification } = require('@/lib/notification-voice') as typeof import('@/lib/notification-voice');

  TaskManager.defineTask<NotificationTaskPayload>(
    BACKGROUND_NOTIFICATION_TASK,
    async ({ data }) => {
      if (!data) return Notifications.BackgroundNotificationTaskResult.NoData;
      const { title, body } = textFromTaskPayload(data);
      speakPushNotification(title, body, ttsFromTaskPayload(data));
      return Notifications.BackgroundNotificationTaskResult.NoData;
    },
  );
}
