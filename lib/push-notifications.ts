import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { apiFetch } from '@/lib/api';
import { channelIdForProfile, ensureAndroidNotificationChannels } from '@/lib/notification-sounds';
import { notificationsNativeAvailable } from '@/lib/notifications-native';
import {
  textFromPushNotification,
  ttsFromPushNotification,
} from '@/lib/push-notification-text';
import { speakPushNotification } from '@/lib/notification-voice';

type ExpoNotifications = typeof import('expo-notifications');

function loadNotifications(): ExpoNotifications | null {
  if (!notificationsNativeAvailable()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as ExpoNotifications;
}

let handlerConfigured = false;

export function ensurePushNotificationHandler(): void {
  if (handlerConfigured) return;
  const Notifications = loadNotifications();
  if (!Notifications) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const { title, body } = textFromPushNotification(notification);
      speakPushNotification(title, body, ttsFromPushNotification(notification));

      const profile = notification.request.content.data?.soundProfile;
      const channel = typeof profile === 'string' ? channelIdForProfile(profile) : undefined;
      const common = {
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      };
      if (Platform.OS === 'android' && channel) {
        return {
          ...common,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        };
      }
      return common;
    },
  });
}

export type PushRegisterResult = { ok: true } | { ok: false; message: string };

export async function registerFcmPushToken(authToken: string | null): Promise<PushRegisterResult> {
  if (!authToken) {
    return { ok: false, message: 'Sign in to enable push alerts.' };
  }
  if (Constants.appOwnership === 'expo') {
    return {
      ok: false,
      message: 'Expo Go does not support FCM. Install the APK (npm run apk:local) and test push there.',
    };
  }
  if (!notificationsNativeAvailable()) {
    return { ok: false, message: 'Push notifications are not available in this build.' };
  }
  const Notifications = loadNotifications();
  if (!Notifications) {
    return { ok: false, message: 'Push notifications are not available in this build.' };
  }

  ensurePushNotificationHandler();

  if (!Device.isDevice) {
    return { ok: false, message: 'Push works on a physical phone, not the emulator.' };
  }

  await ensureAndroidNotificationChannels();

  const { status: existing } = await Notifications.getPermissionsAsync();
  let final = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    final = req.status;
  }
  if (final !== 'granted') {
    return { ok: false, message: 'Allow notifications in system settings.' };
  }

  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    } catch {
      /* ignore */
    }
  }

  let pushToken: string;
  try {
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      const native = await Notifications.getDevicePushTokenAsync();
      pushToken = native.data;
    } else {
      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
      const expo = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId: String(projectId) } : undefined,
      );
      pushToken = expo.data;
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const inExpoGo =
      Constants.appOwnership === 'expo' || /expo go|development build/i.test(detail);
    if (inExpoGo) {
      return {
        ok: false,
        message:
          'Expo Go मध्ये push नाही. PC वरून बिल्ड केलेला release APK install करा (dist/*-release.apk). Expo Go app वरून scan करू नका.',
      };
    }
    return {
      ok: false,
      message: `Push token मिळाला नाही. Settings → Trade AI Pro → Notifications Allow करा, मग npm run apk:standalone पुन्हा build करा. (${detail.slice(0, 120)})`,
    };
  }

  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

  try {
    await apiFetch('/notifications/push/register', {
      method: 'POST',
      token: authToken,
      skipLoader: true,
      body: JSON.stringify({
        token: pushToken,
        platform,
        deviceId: Constants.sessionId,
      }),
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not register push token on API.',
    };
  }
}