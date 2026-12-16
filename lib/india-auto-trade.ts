import { apiFetch } from './api';

/** Client for the API's /india routes. */

type Stats = { trades: number; wins: number; pnl: number };

export type IndiaTrade = {
  _id: string;
  strategyId: string;
  underlying: string;
  timeframe: number;
  side: 'BUY' | 'SELL';
  status: string;
  spotEntry: number;
  spotStop: number;
  spotTarget: number;
  optionSymbol?: string;
  quantity?: number;
  entryPrice?: number;
  lastPrice?: number;
  exitPrice?: number;
  exitReason?: string;
  /** Missing when the option expired while the trading engine was down. */
  pnl?: number;
  entryAt?: string;
  exitAt?: string;
  exitRequested?: boolean;
};

export type IndiaOverview = {
  /** false: the plan has no India auto trade. Nothing new starts; open trades are still managed. */
  planAllowed: boolean;
  /** false: the India worker process is not running. */
  engineRunning: boolean;
  options: {
    brokers: { id: string; name: string }[];
    strategies: { id: string; name: string; side: string }[];
    underlyings: string[];
    timeframes: number[];
  };
  account: { brokerId: string; clientId: string; tokenExpiresAt: string; lastError?: string } | null;
  deployments: {
    _id: string;
    strategyId: string;
    underlying: string;
    timeframe: number;
    lots: number;
    slBufferPoints: number;
    enabled: boolean;
    lastError?: string;
    stats: Stats;
  }[];
  active: IndiaTrade[];
  history: IndiaTrade[];
  totals: Stats;
};

const EXIT_LABELS: Record<string, string> = {
  TARGET: 'Target',
  STOP_LOSS: 'Stop loss',
  SQUARE_OFF: '3:15 square-off',
  MANUAL: 'Closed by you',
  LATE_SQUARE_OFF: 'Late square-off',
  EXPIRED_NO_PRICE: 'Expired, no price',
};

export const exitLabel = (reason?: string) => EXIT_LABELS[reason ?? ''] ?? reason ?? '—';

export function indiaFetch<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  return apiFetch<T>(`/india/${path}`, {
    token,
    method,
    skipLoader: method === 'GET',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export function openPnl(trade: IndiaTrade): number {
  return ((trade.lastPrice ?? 0) - (trade.entryPrice ?? 0)) * (trade.quantity ?? 0);
}

export function rupees(value: number): string {
  return `${value < 0 ? '−' : ''}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function istTime(value?: string): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}
