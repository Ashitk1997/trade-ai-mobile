import type * as Notifications from 'expo-notifications';

import type { SpeakPushOptions } from '@/lib/notification-voice';

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function dataMapFromTask(
  data: Extract<Notifications.NotificationTaskPayload, { data: unknown }>,
): Record<string, unknown> {
  const raw = data.data;
  const fromString = readString(raw?.dataString);
  if (fromString) {
    try {
      const parsed = JSON.parse(fromString) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      /* ignore */
    }
  }
  return (raw as Record<string, unknown> | undefined) ?? {};
}

/** Title/body from FCM background task (APK, app background / headless). */
export function textFromTaskPayload(
  payload: Notifications.NotificationTaskPayload,
): { title: string; body: string } {
  if ('actionIdentifier' in payload) {
    return textFromPushNotification(payload.notification);
  }

  const map = 'data' in payload ? dataMapFromTask(payload) : {};
  const notif = 'notification' in payload && payload.notification ? (payload.notification as Record<string, unknown>) : null;

  const title =
    readString(notif?.title) ||
    readString(map.title) ||
    readString((notif?.request as { content?: { title?: string } } | undefined)?.content?.title);

  const body =
    readString(notif?.body) ||
    readString(map.body) ||
    readString((notif?.request as { content?: { body?: string } } | undefined)?.content?.body);

  return { title, body };
}

export function textFromPushNotification(
  notification: Notifications.Notification,
): { title: string; body: string } {
  const content = notification.request.content;
  const data = content.data ?? {};
  const title =
    (content.title ?? '').trim() ||
    (typeof data.title === 'string' ? data.title.trim() : '');
  const body =
    (content.body ?? '').trim() || (typeof data.body === 'string' ? data.body.trim() : '');
  return { title, body };
}

function ttsFromMap(data: Record<string, unknown>): SpeakPushOptions {
  const ttsText = readString(data.ttsText);
  const voiceUrl = readString(data.voiceUrl);
  const raw = data.ttsLang;
  const ttsLang = raw === 'mr-IN' || raw === 'en-IN' ? raw : undefined;
  return {
    ...(ttsText ? { ttsText } : {}),
    ...(voiceUrl ? { voiceUrl } : {}),
    ...(ttsLang ? { ttsLang } : {}),
  };
}

export function ttsFromPushNotification(notification: Notifications.Notification): SpeakPushOptions {
  const data = notification.request.content.data ?? {};
  return ttsFromMap(data as Record<string, unknown>);
}

export function ttsFromTaskPayload(
  payload: Notifications.NotificationTaskPayload,
): SpeakPushOptions {
  if ('actionIdentifier' in payload) {
    return ttsFromPushNotification(payload.notification);
  }
  const map = 'data' in payload ? dataMapFromTask(payload) : {};
  return ttsFromMap(map);
}