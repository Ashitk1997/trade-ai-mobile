import * as Speech from 'expo-speech';

import { resolveIndianTtsLang, type IndianTtsLang } from '@/lib/notification-tts-locale';

export function pickDeviceTtsLang(text: string, override?: IndianTtsLang): IndianTtsLang {
  if (override === 'mr-IN' || override === 'en-IN') return override;
  return resolveIndianTtsLang(text);
}

let installed: Promise<string[]> | null = null;

/** Languages of the phone's text-to-speech voices ("mr-in", "hi-in", ...), read once. Empty when the phone does not say. */
function installedLanguages(): Promise<string[]> {
  installed ??= Speech.getAvailableVoicesAsync()
    .then((voices) => voices.map((voice) => voice.language.toLowerCase().replace('_', '-')))
    .catch(() => []);
  return installed;
}

/**
 * Many Android phones have no Marathi voice; asked for mr-IN they stay silent or read in English. Then a Hindi voice
 * reads the Devanagari text instead. When the phone lists no voices at all, mr-IN is asked anyway.
 */
async function voiceLanguage(lang: IndianTtsLang): Promise<IndianTtsLang> {
  if (lang !== 'mr-IN') return lang;
  const languages = await installedLanguages();
  if (!languages.length || languages.some((l) => l.startsWith('mr'))) return 'mr-IN';
  return languages.some((l) => l.startsWith('hi')) ? 'hi-IN' : 'mr-IN';
}

export function speakDeviceLine(line: string, lang: IndianTtsLang): void {
  void voiceLanguage(lang).then((language) => {
    Speech.stop();
    Speech.speak(line, {
      language,
      rate: language === 'en-IN' ? 0.88 : 0.82,
      volume: 1,
    });
  });
}
