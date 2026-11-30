import * as Speech from 'expo-speech';

import { pickDeviceTtsLang, speakDeviceLine } from '@/lib/notification-tts-device';

let lastSpokenKey = '';
let lastSpokenAt = 0;

export type SpeakPushOptions = {
  ttsText?: string;
  ttsLang?: 'mr-IN' | 'en-IN';
  voiceUrl?: string;
};

const voiceMp3Enabled = () => process.env.EXPO_PUBLIC_VOICE_MP3 === '1';

/**
 * Push voice — b3-stable path uses device TTS (ttsText / title+body).
 * API still sends voiceUrl for web; optional MP3 when EXPO_PUBLIC_VOICE_MP3=1 + expo-av installed.
 */
export function speakPushNotification(
  title: string,
  body: string,
  options?: SpeakPushOptions,
): void {
  const titleTrim = title.trim();
  const bodyTrim = body.trim();
  const fallbackText = (options?.ttsText?.trim() || [titleTrim, bodyTrim].filter(Boolean).join('. ')).slice(
    0,
    500,
  );
  if (!fallbackText && !options?.voiceUrl?.trim()) return;

  const key = `${options?.voiceUrl ?? ''}:${fallbackText.slice(0, 180)}`;
  const now = Date.now();
  if (key === lastSpokenKey && now - lastSpokenAt < 2500) return;
  lastSpokenKey = key;
  lastSpokenAt = now;

  const lang = pickDeviceTtsLang(fallbackText, options?.ttsLang);

  const voiceUrl = options?.voiceUrl?.trim();
  if (voiceUrl && voiceMp3Enabled()) {
    void import('@/lib/push-voice-playback')
      .then((mod) => mod.playPushVoiceUrl(voiceUrl))
      .then((ok) => {
        if (!ok && fallbackText) speakDeviceLine(fallbackText, lang);
      })
      .catch(() => {
        if (fallbackText) speakDeviceLine(fallbackText, lang);
      });
    return;
  }

  if (fallbackText) speakDeviceLine(fallbackText, lang);
}