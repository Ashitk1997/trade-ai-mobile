import * as Speech from 'expo-speech';

import { resolveIndianTtsLang, type IndianTtsLang } from '@/lib/notification-tts-locale';

export function pickDeviceTtsLang(text: string, override?: IndianTtsLang): IndianTtsLang {
  if (override === 'mr-IN' || override === 'en-IN') return override;
  return resolveIndianTtsLang(text);
}

export function speakDeviceLine(line: string, lang: IndianTtsLang): void {
  Speech.stop();
  Speech.speak(line, {
    language: lang,
    rate: lang === 'mr-IN' ? 0.82 : 0.88,
    volume: 1,
  });
}