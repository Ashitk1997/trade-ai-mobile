export const DEVANAGARI = /[\u0900-\u097F]/;

const ROMAN_MR =
  /\b(ahe|zale|zala|adhic|kele|nahi|trail zala ahe|stop loss ha|price la|pahije|zalyavar)\b/i;

export function isRomanMarathi(text: string): boolean {
  return ROMAN_MR.test(text.trim());
}

export function resolveIndianTtsLang(text: string): 'mr-IN' | 'en-IN' {
  return DEVANAGARI.test(text) || isRomanMarathi(text) ? 'mr-IN' : 'en-IN';
}

export function preferMarathiVoice(
  body: string,
  options?: { ttsText?: string; ttsLang?: string },
): boolean {
  if (options?.ttsLang === 'mr-IN') return true;
  const tts = options?.ttsText?.trim();
  if (tts && DEVANAGARI.test(tts)) return true;
  return isRomanMarathi(body);
}

export type IndianTtsLang = 'mr-IN' | 'hi-IN' | 'en-IN';

export const MARATHI_FALLBACK_LANGS: IndianTtsLang[] = ['mr-IN', 'hi-IN', 'en-IN'];