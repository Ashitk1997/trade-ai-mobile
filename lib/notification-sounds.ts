import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { notificationsNativeAvailable } from '@/lib/notifications-native';

function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

export type PushSoundProfile = 'default' | 'error' | 'warn' | 'success' | 'trade';

const SOUND_FILES: Record<PushSoundProfile, string> = {
  default: 'notif_default.wav',
  error: 'notif_error.wav',
  warn: 'notif_warn.wav',
  success: 'notif_success.wav',
  trade: 'notif_trade.wav',
};

const CHANNEL_IDS: Record<PushSoundProfile, string> = {
  default: 'tradeai_default',
  error: 'tradeai_error',
  warn: 'tradeai_warn',
  success: 'tradeai_success',
  trade: 'tradeai_trade',
};

const CHANNEL_LABELS: Record<PushSoundProfile, string> = {
  default: 'General',
  error: 'Errors',
  warn: 'Warnings',
  success: 'Updates',
  trade: 'TG trades',
};

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  if (isExpoGo() || !notificationsNativeAvailable()) return;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications') as typeof import('expo-notifications');

  const profiles = Object.keys(SOUND_FILES) as PushSoundProfile[];
  for (const profile of profiles) {
    try {
      await Notifications.setNotificationChannelAsync(CHANNEL_IDS[profile], {
        name: CHANNEL_LABELS[profile],
        importance:
          profile === 'error'
            ? Notifications.AndroidImportance.MAX
            : profile === 'warn'
              ? Notifications.AndroidImportance.HIGH
              : Notifications.AndroidImportance.DEFAULT,
        sound: SOUND_FILES[profile],
        enableVibrate: true,
        vibrationPattern:
          profile === 'error' ? [0, 280, 120, 280] : profile === 'warn' ? [0, 200, 140, 200] : [0, 160],
      });
    } catch {
      /* channel may exist or sound asset missing — continue */
    }
  }
}

export function channelIdForProfile(profile: string): string {
  if (profile in CHANNEL_IDS) return CHANNEL_IDS[profile as PushSoundProfile];
  return CHANNEL_IDS.default;
}