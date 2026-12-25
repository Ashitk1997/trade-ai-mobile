import { indiaFetch } from './india-auto-trade';

/** Client for India Index Strategies (Telegram alerts), the API's /india/alerts routes. */

export type AlertStrategy = {
  /** Short name after # in Telegram alerts, e.g. BE. */
  code?: string;
  id: string; name: string; side: 'BUY' | 'SELL' | 'BOTH'; summary: string;
  timeframes: number[]; defaultSlBuffer: number; expiryDayOnly: string[];
  /** Half is sold at TP1, so lots are 2, 4, 6… */
  evenLots?: boolean;
  /** Its exits depend on the lots; any number works. */
  sellsByLots?: boolean;
};
export type AlertSetting = {
  id: string; strategyId: string; strategyName: string; underlying: string; timeframe: number;
  slBufferPoints: number; lots?: number; enabled: boolean; sendFree?: boolean; telegramChatId: string; lastError: string;
  stats: { closed: number; wins: number; points: number };
};
export type AlertSignal = {
  id: string; settingId: string; strategyId: string; strategyName: string; underlying: string; timeframe: number;
  side: 'BUY' | 'SELL'; status: 'WAITING' | 'OPEN' | 'CLOSED' | 'CANCELLED'; tradingDay: string;
  spotEntry: number; spotStop: number; spotTarget1?: number; spotTarget?: number; target1Done: boolean; /** Parts and lots booked so far. */ partsSold?: number; lotsSold?: number; lots?: number;
  strike?: number; optionType?: string; expiry?: string; spotAtEntry?: number; spotAtExit?: number;
  exitReason?: string; points?: number; createdAt?: string; entryAt?: string; exitAt?: string;
  /** Option prices (whole rupees): entry, exit, option points; HIGH and its rupees for 1 lot. */
  premiumEntry?: number; premiumExit?: number; optionPoints?: number; premiumHigh?: number; highPoints?: number; highPnl?: number; lotSize?: number;
};
export type AlertsOverview = {
  planAllowed: boolean; upstoxConfigured: boolean; telegramConfigured: boolean;
  channel: { telegramChatId: string; reportDay?: string; reportError?: string; freeChatId?: string; premiumLink?: string };
  options: { strategies: AlertStrategy[]; underlyings: string[] };
  settings: AlertSetting[];
  signals: AlertSignal[];
};

export const alertsFetch = <T>(path: string, token: string, method = 'GET', body?: unknown) =>
  indiaFetch<T>(path ? `alerts/${path}` : 'alerts', token, method, body);

const REASON: Record<string, string> = {
  TARGET: 'Target', CONVERSION: 'Conversion line', BASE: 'Base line', CLOUD: 'Back in the cloud', STOP_LOSS: 'Stop loss', BREAKEVEN: 'Cost after TP1', SQUARE_OFF: '3:15 close', LATE_SQUARE_OFF: 'Next day',
  INVALIDATED: 'SL before entry', MISSED: 'Target before entry', SESSION_END: 'No entry today', STOPPED: 'Switched off',
};
/** Short status for a list: waiting, open, TP1, or how it ended. */
export function signalStatus(s: AlertSignal): { label: string; tone: 'good' | 'bad' | 'neutral' | 'warn' } {
  if (s.status === 'WAITING') return { label: 'Waiting', tone: 'warn' };
  if (s.status === 'OPEN') return { label: s.partsSold ? `${s.lotsSold ?? s.partsSold}/${s.lots ?? 3} lots booked · open` : s.target1Done ? 'TP1 · open' : 'Open', tone: 'good' };
  const label = REASON[s.exitReason ?? ''] ?? s.exitReason ?? '—';
  if (s.status === 'CANCELLED') return { label, tone: 'neutral' };
  return {
    label: s.target1Done && s.exitReason !== 'TARGET' ? `TP1, then ${label.toLowerCase()}` : label,
    tone: (s.points ?? 0) > 0 ? 'good' : (s.points ?? 0) < 0 ? 'bad' : 'neutral',
  };
}

export const pointsText = (value: number) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })} pts`;

/** The daily report of one IST day: totals and the picture (PNG, base64). */
export type DailyReport = {
  day: string; trades: number; wins: number; points: number; rupees: number; cancelled: number; unpriced: number;
  rows: number; png: string; filename: string;
};

/** Today in India (YYYY-MM-DD). */
export const istToday = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
