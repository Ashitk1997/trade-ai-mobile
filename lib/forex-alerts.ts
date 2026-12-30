import { apiFetch } from './api';

/** Client for Forex Strategies alerts, the API's /forex-alerts routes. */

export type ForexStrategy = {
  id: string; name: string;
  /** Short name after # in Telegram alerts, e.g. GS. */
  code: string;
  /** Engines enter at market; candlestick patterns wait for a breakout or retest. */
  kind: 'engine' | 'candlestick';
  side: 'BUY' | 'SELL' | 'BOTH'; summary: string;
  /** Candle sizes in minutes. */
  timeframes: number[];
  symbols: string[];
};
export type ForexAlertSetting = {
  id: string; strategyId: string; strategyName: string; symbol: string; timeframe: number;
  enabled: boolean; sendFree: boolean; telegramChatId: string;
  mt5AutoTrade: boolean; accountId: string; lots: number; slTrail?: boolean; lastError: string;
  stats: { closed: number; wins: number; pips: number };
};
export type ForexAlertSignal = {
  id: string; settingId: string; strategyId: string; strategyName: string; symbol: string; timeframe: number;
  side: 'BUY' | 'SELL'; status: 'WAITING' | 'OPEN' | 'CLOSED' | 'CANCELLED'; entryType: 'MARKET' | 'STOP' | 'LIMIT';
  entry: number; stop: number; target1?: number; target: number; target1Done: boolean;
  exitPrice?: number; exitReason?: string; pips?: number; mt5Error?: string;
  /** HIGH: best price in the trade's favour since the entry, and its pips. */
  priceHigh?: number; highPips?: number;
  createdAt?: string; entryAt?: string; exitAt?: string;
};
export type ForexAlertsOverview = {
  planAllowed: boolean; feedConnected: boolean; feedSource?: 'MT5' | 'FREE' | 'OFF'; telegramConfigured: boolean;
  channel: { telegramChatId: string; freeChatId: string; premiumLink: string; reportDay: string; reportError: string };
  options: { strategies: ForexStrategy[]; symbols: string[] };
  accounts: { id: string; label: string }[];
  settings: ForexAlertSetting[];
  signals: ForexAlertSignal[];
};
/** The daily report of one IST day: totals in pips and the picture (PNG, base64). */
export type ForexDailyReport = {
  day: string; trades: number; wins: number; pips: number; open: number; cancelled: number; rows: number; png: string; filename: string;
};

export function forexAlertsFetch<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  return apiFetch<T>(path ? `/forex-alerts/${path}` : '/forex-alerts', {
    token,
    method,
    skipLoader: method === 'GET',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** 5 → 5m, 60 → 1h, 1440 → 1D. */
export function timeframeLabel(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) return `${minutes / 1440}D`;
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes}m`;
}

/** Gold moves in dollars ($2 = 20 pips); the free group steps by $2 for gold and 10 pips for pairs. */
export const freeStepText = (symbol: string) => (symbol.startsWith('XAU') ? '$2' : '10 pips');

const REASON: Record<string, string> = {
  TARGET: 'TP2 hit', STOP_LOSS: 'Stop loss', WEEK_END: 'Week end close', STOPPED: 'Switched off',
  INVALIDATED: 'SL before entry', MISSED: 'Target before entry', EXPIRED: 'No entry in time',
};
/** Short status for a list: waiting, open, TP1, or how it ended. */
export function forexSignalStatus(s: ForexAlertSignal): { label: string; tone: 'good' | 'bad' | 'neutral' | 'warn' } {
  if (s.status === 'WAITING') return { label: 'Waiting', tone: 'warn' };
  if (s.status === 'OPEN') return { label: s.target1Done ? 'TP1 hit · open' : 'Active · open', tone: 'good' };
  const label = REASON[s.exitReason ?? ''] ?? s.exitReason ?? '—';
  if (s.status === 'CANCELLED') return { label, tone: 'neutral' };
  const pips = s.pips ?? 0;
  return {
    label: s.target1Done && s.exitReason !== 'TARGET' ? `TP1, then ${label.toLowerCase()}` : label,
    tone: pips > 0 ? 'good' : pips < 0 ? 'bad' : 'neutral',
  };
}

export const pipsText = (value: number) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Math.round(value * 10) / 10).toLocaleString('en-IN')} pips`;

/** One alert row to add: a strategy on a symbol and timeframe. */
export type ForexCombo = { strategyId: string; name: string; symbol: string; timeframe: number; candle: boolean };
