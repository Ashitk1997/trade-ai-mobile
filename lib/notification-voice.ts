import { AppState } from 'react-native';

import { getApiBaseUrl } from '@/lib/config';
import { pickDeviceTtsLang, speakDeviceLine } from '@/lib/notification-tts-device';

let lastSpokenKey = '';
let lastSpokenAt = 0;

export type SpeakPushOptions = {
  ttsText?: string;
  ttsLang?: 'mr-IN' | 'en-IN';
  voiceUrl?: string;
};

/** The server's MP3 (same voice as the web) is played unless EXPO_PUBLIC_VOICE_MP3=0. */
const voiceMp3Enabled = () => process.env.EXPO_PUBLIC_VOICE_MP3 !== '0';

const VOICE_CLIP = /\/notifications\/voice\/([a-f0-9-]+)/i;

/**
 * The clip from this app's own API: the server may build the link with its local address (127.0.0.1), which a phone
 * cannot open. The web does the same through its proxy.
 */
function clipUrl(voiceUrl: string): string {
  const id = voiceUrl.match(VOICE_CLIP)?.[1];
  return id ? `${getApiBaseUrl()}/notifications/voice/${id}` : voiceUrl;
}

/**
 * Push voice: the server's MP3 (the web's voice, so Marathi sounds right) while the app is open; otherwise, or when
 * it does not play, the phone's text-to-speech (Marathi, or Hindi when the phone has no Marathi voice).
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
  // Closed or in the background the MP3 may not play; the phone's voice speaks there.
  if (voiceUrl && voiceMp3Enabled() && AppState.currentState === 'active') {
    void import('@/lib/push-voice-playback')
      .then((mod) => mod.playPushVoiceUrl(clipUrl(voiceUrl)))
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