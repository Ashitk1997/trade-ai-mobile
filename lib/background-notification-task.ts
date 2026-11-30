import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { textFromTaskPayload, ttsFromTaskPayload } from '@/lib/push-notification-text';
import { speakPushNotification } from '@/lib/notification-voice';

/** Must match Notifications.registerTaskAsync — loaded at app startup. */
export const BACKGROUND_NOTIFICATION_TASK = 'BACKGROUND-NOTIFICATION-TASK';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  BACKGROUND_NOTIFICATION_TASK,
  async ({ data }) => {
    if (!data) return Notifications.BackgroundNotificationTaskResult.NoData;
    const { title, body } = textFromTaskPayload(data);
    speakPushNotification(title, body, ttsFromTaskPayload(data));
    return Notifications.BackgroundNotificationTaskResult.NoData;
  },
);