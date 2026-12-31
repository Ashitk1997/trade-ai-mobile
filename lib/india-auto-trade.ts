import { apiFetch } from './api';
import type { StrategyOptions } from '@/lib/ichimoku-options';

/** Client for the API's /india routes. */

type Stats = { trades: number; wins: number; pnl: number };

/** Trailing stop settings of a strategy; off when `trailDistanceR` is missing. */
export type TrailSettings = { trailStartR?: number; trailDistanceR?: number; trailRemoveTarget?: boolean };
/** For lists: "Off", or when it starts, how far behind, and whether the target was removed. */
export function trailText(t: TrailSettings): string {
  return t.trailDistanceR === undefined ? 'Off'
    : `from ${t.trailStartR ?? 0}R profit, ${t.trailDistanceR}R behind${t.trailRemoveTarget ? ', no target' : ''}`;
}

export type IndiaTrade = TrailSettings & {
  /** About what the option costs at the SL and the targets. */
  premiumStop?: number;
  premiumTarget1?: number;
  premiumTarget?: number;
  /** Where the trailing stop is now (index level), once it has moved. */
  trailStop?: number;
  _id: string;
  strategyId: string;
  underlying: string;
  timeframe: number;
  side: 'BUY' | 'SELL';
  status: string;
  spotEntry: number;
  spotStop: number;
  spotTarget?: number;
  optionSymbol?: string;
  lots: number;
  strike?: number;
  /** Option expiry, YYYY-MM-DD. */
  expiry?: string;
  quantity?: number;
  entryPrice?: number;
  lastPrice?: number;
  /** Index price at the last update of an open trade. */
  lastSpot?: number;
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
  /** Strategies with their own exits: the sales so far. Their average is target1Price. */
  partSales?: Array<{ part: string; quantity: number; price: number }>;
  mode?: 'PAPER' | 'LIVE';
  /** Live: ENTERING = buy order working, EXITING = selling. */
  liveStep?: 'ENTERING' | 'HOLDING' | 'EXITING';
  /** Live: where the last order stands at the broker, with its number. */
  orderText?: string;
  /** Live: the last problem with the broker's orders. */
  liveError?: string;
};

/** A plan or add-on with India auto trade that can be bought now. */
export type IndiaOffer = { id: string; name: string; priceMonthlyInr: number; features: string[] };

export type IndiaStrategy = {
  id: string;
  name: string;
  side: string;
  /** For customers: what it looks for and how it exits. */
  summary?: string;
  /** Limits and suggested values of this strategy; missing = no limit. */
  timeframes?: number[];
  evenLots?: boolean;
  /** Its exits depend on the lots; any number works. */
  sellsByLots?: boolean;
  /** Has its own exits, so no trailing SL (R). */
  noTrail?: boolean;
  /** Has the Ichimoku settings (StrategyOptions). */
  configurable?: boolean;
  /** Its FVG entries can be switched. */
  fvgEntries?: boolean;
  /** The user cannot choose another target. */
  fixedTarget?: boolean;
  defaultSlBuffer?: number;
  /** Indices on which it trades only on expiry day. */
  expiryDayOnly?: string[];
  /** India Fusion AI: entry end times; no SL buffer; reverses on the opposite call; auto trade only; locked without the plan. */
  entryUntil?: string[];
  noSlBuffer?: boolean;
  reverses?: boolean;
  tradeOnly?: boolean;
  locked?: boolean;
  feature?: string;
};

/** A strategy the user added. */
export type IndiaDeployment = TrailSettings & StrategyOptions & {
  _id: string;
  strategyId: string;
  underlying: string;
  timeframe: number;
  lots: number;
  slBufferPoints: number;
  enabled: boolean;
  lastError?: string;
  /** Why a setup others wait for is not taken here now. */ note?: string; stats: Stats;
  /** LIVE: real orders with the broker. */
  mode?: 'PAPER' | 'LIVE';
  /** India Fusion AI: no new trade from this IST time. */
  entryUntil?: string;
};

/** A live setup that was not bought, with the broker's reason. */
export type RefusedTrade = {
  _id: string; strategyId: string; underlying: string; timeframe: number; side: 'BUY' | 'SELL'; lots: number;
  strike?: number; expiry?: string; exitReason?: string; liveError?: string; orderText?: string; updatedAt?: string;
};
/** What the test order did, step by step. `attention`: something may still be open at the broker. */
export type OrderTestResult = { ok: boolean; attention: boolean; steps: { name: string; ok: boolean; detail: string }[] };

export type IndiaOverview = {
  /** false: the plan has no India auto trade. Nothing new starts; open trades are still managed. */
  planAllowed: boolean;
  /** Only without the plan. A missing plan or add-on is not on sale yet. */
  offer?: { plan?: IndiaOffer; addon?: IndiaOffer; hasPaidPlan: boolean };
  /** false: the India worker process is not running. */
  engineRunning: boolean;
  options: {
    /** login: the broker's own login page. 'client' needs the client ID first; null = only a pasted token. */
    // needsLogin false: paper trading goes on after the login has ended.
    /** enabled false: the owner turned it off; listed only because this account is connected to it. */
    brokers: { id: string; name: string; tokenSteps?: string[]; login: 'client' | 'direct' | null; needsLogin?: boolean; enabled?: boolean }[];
    strategies: IndiaStrategy[];
    underlyings: string[];
    timeframes: number[];
  };
  account: { brokerId: string; clientId: string; tokenExpiresAt: string; lastError?: string; liveMaxLots?: number; liveMaxDailyLoss?: number } | null;
  /** Live trading. `allowed`: this user may switch a strategy to live. `server`: INDIA_LIVE on the server. */
  live?: {
    server: 'off' | 'owner' | 'all'; allowed: boolean; maxLots: number; maxDailyLoss: number;
    haltedToday: boolean; todayPnl: number; todayTrades: number;
  };
  deployments: IndiaDeployment[];
  active: IndiaTrade[];
  history: IndiaTrade[];
  /** Live setups of the last week that were not bought. Missing from an older API. */
  refused?: RefusedTrade[];
  totals: Stats;
};

const EXIT_LABELS: Record<string, string> = {
  TARGET: 'Target',
  TARGET_1: 'TP1',
  CLOUD: 'Cloud exit',
  CONVERSION: 'Conversion line',
  BASE: 'Base line',
  STOP_LOSS: 'Stop loss',
  BREAKEVEN: 'Breakeven',
  TRAILING_STOP: 'Trailing SL',
  SQUARE_OFF: '3:15 square-off',
  MANUAL: 'Closed by you',
  REVERSED: 'Reversed (opposite call)',
  LATE_SQUARE_OFF: 'Late square-off',
  EXPIRED_NO_PRICE: 'Expired, no price',
  DAILY_LOSS_LIMIT: 'Daily loss limit',
  BROKER_STOP: 'Broker stop',
  ORDER_REJECTED: 'Order refused',
  NOT_FILLED: 'Not filled',
  LIVE_BLOCKED: 'Live blocked',
  NO_POSITION: 'Closed in broker app',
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

/** What a broker's login page sends back (Dhan: tokenId, Zerodha: request_token, Angel One: auth_token...). */
export const LOGIN_RETURN_PARAMS = ['tokenId', 'request_token', 'auth_token', 'refresh_token', 'feed_token'] as const;

/** The login fields among these query params, or null when they are not a return from a broker's login page. */
export function loginReturn(params: Record<string, unknown> | null | undefined): Record<string, string> | null {
  const back: Record<string, string> = {};
  for (const key of LOGIN_RETURN_PARAMS) {
    const value = params?.[key];
    if (typeof value === 'string' && value) back[key] = value;
  }
  return back.tokenId || back.request_token || back.auth_token ? back : null;
}

/** Positions screen (GET /india/positions): open trades with their profit or loss now, and setups not bought yet. */
/** HIGH: best option price since the entry, its points and rupees on the whole quantity. Not on older trades. */
export type HighFields = { premiumHigh?: number; highPoints?: number; highPnl?: number };
export type IndiaPosition = HighFields & {
  /** About what the option costs at the SL and the targets. */
  premiumStop?: number;
  premiumTarget1?: number;
  premiumTarget?: number;
  id: string;
  mode: 'PAPER' | 'LIVE';
  strategyId: string;
  strategyName: string;
  underlying: string;
  timeframe: number;
  side: 'BUY' | 'SELL';
  contract: string;
  expiry?: string;
  lots: number;
  quantity?: number;
  entryPrice?: number;
  lastPrice?: number;
  points?: number;
  pnl?: number;
  /** Premium paid for the whole quantity bought. */
  capital?: number;
  /** Estimated brokerage and taxes, the sale counted at the price now. */
  charges?: number;
  netPnl?: number;
  spotEntry: number;
  spotStop: number;
  spotTarget1?: number;
  spotTarget?: number;
  lastSpot?: number;
  target1Done: boolean;
  /** Parts and lots sold so far, and their average price. */
  partsSold?: number;
  lotsSold?: number;
  partsPrice?: number;
  entryAt?: string;
  closing: boolean;
  /** Live: where the last order stands at the broker, with its number. */
  orderText?: string;
  liveError?: string;
};
export type IndiaWaiting = {
  /** Live: where the last order stands at the broker, with its number. */
  orderText?: string;
  liveError?: string;
  /** About what the option costs at the SL and the targets. */
  premiumStop?: number;
  premiumTarget1?: number;
  premiumTarget?: number;
  id: string;
  mode: 'PAPER' | 'LIVE';
  strategyName: string;
  underlying: string;
  timeframe: number;
  side: 'BUY' | 'SELL';
  entryType: 'STOP' | 'LIMIT' | 'MARKET';
  spotEntry: number;
  spotStop: number;
  spotTarget?: number;
  lots: number;
  /** Estimated option price at the entry, and the capital it would need; missing without an estimate. */
  premium?: number;
  capital?: number;
};
export type IndiaClosedPosition = HighFields & {
  id: string;
  mode: 'PAPER' | 'LIVE';
  strategyName: string;
  underlying: string;
  timeframe: number;
  side: 'BUY' | 'SELL';
  contract: string;
  lots: number;
  quantity?: number;
  entryPrice?: number;
  exitPrice?: number;
  target1Done: boolean;
  /** Parts and lots sold so far, and their average price. */
  partsSold?: number;
  lotsSold?: number;
  partsPrice?: number;
  points?: number;
  pnl?: number;
  capital?: number;
  charges?: number;
  netPnl?: number;
  exitReason?: string;
  entryAt?: string;
  exitAt?: string;
};
export type PositionTotals = { pnl: number; charges: number; netPnl: number; capital: number };
export type IndiaPositions = {
  open: IndiaPosition[];
  closed: IndiaClosedPosition[];
  waiting: IndiaWaiting[];
  summary: {
    open: number; closed: number; waiting: number; profitable: number; losing: number;
    pnl: number; paperPnl: number; livePnl: number;
    openTotals: PositionTotals; closedTotals: PositionTotals;
    day: { pnl: number; charges: number; netPnl: number };
  };
};
export type PositionFilter = 'ALL' | 'PAPER' | 'LIVE';

export type HistoryTotals = { trades: number; wins: number; pnl: number; charges: number; netPnl: number };
export type IndiaPositionHistory = {
  from: string;
  to: string;
  /** Oldest day the history goes back to (a year). */
  oldest: string;
  page: number;
  pages: number;
  total: number;
  rows: Array<IndiaClosedPosition & { tradingDay: string }>;
  days: Array<HistoryTotals & { day: string }>;
  summary: HistoryTotals & { winRate: number };
  insights?: HistoryInsights;
  strategies: Array<{ id: string; name: string }>;
};
type InsightGroup = { id: string; name: string; trades: number; wins: number; winRate: number; pnl: number; netPnl: number; /** Null when nothing was lost. */ profitFactor?: number | null; /** Net per 100 rupees of premium paid. */ returnPct?: number | null };
type TradeRef = { id: string; contract: string; strategyName: string; tradingDay: string; netPnl: number };
/** Every matching trade (not only the page): wins and losses, best and worst, per strategy, index and day. */
export type HistoryInsights = {
  losses: number;
  avgWin: number;
  avgLoss: number;
  profitFactor: number | null;
  maxDrawdown: number;
  expectancy: number;
  capital: number;
  high?: { trades: number; points: number; pnl: number; missed: number };
  best?: TradeRef;
  worst?: TradeRef;
  byStrategy: InsightGroup[];
  byIndex: InsightGroup[];
  daily: Array<{ day: string; trades: number; netPnl: number; cumulative: number }>;
  /** By the IST hour a trade was opened in. */
  byHour?: Array<{ hour: number; trades: number; wins: number; netPnl: number }>;
  exits: Array<{ reason: string; label: string; count: number; netPnl?: number }>;
};
export type ReportFile = { filename: string; mimeType: string; data: string; trades: number };
export type ReportChats = { configured: boolean; chats: Array<{ id: string; label: string }> };
export type HistoryResult = 'ALL' | 'PROFIT' | 'LOSS';
