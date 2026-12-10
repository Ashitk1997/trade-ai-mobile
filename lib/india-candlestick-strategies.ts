export const INDIA_INSTRUMENT_PRESETS = [
  { instrumentKey: 'NSE_INDEX|Nifty 50', symbol: 'NIFTY', label: 'Nifty 50' },
  { instrumentKey: 'BSE_INDEX|SENSEX', symbol: 'SENSEX', label: 'Sensex' },
  { instrumentKey: 'NSE_INDEX|Nifty Bank', symbol: 'BANKNIFTY', label: 'Bank Nifty' },
] as const;

export type IndiaCandlestickConfigUpsert = {
  enabled?: boolean;
  instrumentKey?: string;
  symbol?: string;
  timeframe?: string;
  entryMode?: string;
  tickSizeOverride?: number;
  telegramChatId?: string;
  notificationsEnabled?: boolean;
};

export function buildIndiaCandlestickConfigUpsertBody(
  current: Record<string, unknown>,
  patch: Record<string, unknown>,
): IndiaCandlestickConfigUpsert {
  const merged = { ...current, ...patch };
  const body: IndiaCandlestickConfigUpsert = {};
  const keys: (keyof IndiaCandlestickConfigUpsert)[] = [
    'enabled',
    'instrumentKey',
    'symbol',
    'timeframe',
    'entryMode',
    'tickSizeOverride',
    'telegramChatId',
    'notificationsEnabled',
  ];
  for (const key of keys) {
    const v = merged[key];
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && v.trim() === '' && key !== 'telegramChatId') continue;
    body[key] = v as IndiaCandlestickConfigUpsert[typeof key];
  }
  if (patch.enabled !== undefined) body.enabled = Boolean(patch.enabled);
  if ('telegramChatId' in patch && typeof patch.telegramChatId === 'string') {
    body.telegramChatId = patch.telegramChatId.trim();
  }
  return body;
}