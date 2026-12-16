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
  /** Only for strategies that sell half at a first target; `quantity` stays the bought total. */
  spotTarget1?: number;
  target1Done?: boolean;
  target1Quantity?: number;
  target1Price?: number;
};

export type IndiaStrategy = {
  id: string;
  name: string;
  side: string;
  /** Limits and suggested values of this strategy; missing = no limit. */
  timeframes?: number[];
  evenLots?: boolean;
  defaultSlBuffer?: number;
  /** Indices on which it trades only on expiry day. */
  expiryDayOnly?: string[];
};

export type IndiaOverview = {
  /** false: the plan has no India auto trade. Nothing new starts; open trades are still managed. */
  planAllowed: boolean;
  /** false: the India worker process is not running. */
  engineRunning: boolean;
  options: {
    /** login: the broker's own login page. 'client' needs the client ID first; null = only a pasted token. */
    brokers: { id: string; name: string; tokenSteps?: string[]; login: 'client' | 'direct' | null }[];
    strategies: IndiaStrategy[];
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
  BREAKEVEN: 'Breakeven',
  SQUARE_OFF: '3:15 square-off',
  MANUAL: 'Closed by you',
  LATE_SQUARE_OFF: 'Late square-off',
  EXPIRED_NO_PRICE: 'Expired, no price',
};

/** `half`: half was sold at the first target before this exit. */
export function exitLabel(reason?: string, half = false): string {
  const label = EXIT_LABELS[reason ?? ''] ?? reason ?? '—';
  return half ? `TP1, then ${reason === 'TARGET' ? 'TP2' : label.toLowerCase()}` : label;
}

export function indiaFetch<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  return apiFetch<T>(`/india/${path}`, {
    token,
    method,
    skipLoader: method === 'GET',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** Result of an open trade so far, with the half that was already sold. */
export function openPnl(trade: IndiaTrade): number {
  const sold = trade.target1Quantity ?? 0;
  const entry = trade.entryPrice ?? 0;
  return ((trade.lastPrice ?? 0) - entry) * ((trade.quantity ?? 0) - sold) + ((trade.target1Price ?? 0) - entry) * sold;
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
