/** Client for the India Fusion AI agent, the API's /india/fusion routes (platform staff only for now). */
import { indiaFetch } from './india-auto-trade';

export type FusionDecision = 'BUY_CE' | 'BUY_PE' | 'WAIT';

export type FusionPlan = {
  entry: number; stop: number; target1: number; target2: number; risk: number;
  strike?: number; optionType?: 'CE' | 'PE'; premiumEntry?: number; premiumStop?: number; premiumTarget1?: number; premiumTarget2?: number;
};

export type FusionSnapshot = {
  id: string; underlying: string; tradingDay: string; at: number; source: 'SCAN' | 'MANUAL';
  decision: FusionDecision; score: number; confidence: number; spot: number;
  technical: number; options?: number; news?: number; pcr?: number; support?: number; resistance?: number;
  expiryDay: boolean; expiry?: string;
  reasons?: { technical: string[]; options: string[]; news: string[]; notes: string[] };
  headlines?: Array<{ title: string; source: string; url?: string; tone: number }>;
  plan?: FusionPlan; explanation: string; alerted: boolean;
};

export type AlertUntil = '13:00' | '15:15' | '15:30';
export type FusionSetting = {
  enabled: boolean; underlyings: string[]; telegramChatId: string; aiExplain: boolean; alertUntil: AlertUntil; slTrail?: boolean; lastError: string;
};

/** When new alerts stop. 13:00 did best in the 6-month backtest. */
export const ALERT_UNTIL_CHOICES: Array<{ value: AlertUntil; label: string; hint: string }> = [
  { value: '13:00', label: '1:00 PM', hint: 'Best in backtest' },
  { value: '15:15', label: '3:15 PM', hint: 'Square-off' },
  { value: '15:30', label: '3:30 PM', hint: 'Market close' },
];
export const alertUntilLabel = (value: AlertUntil) => ALERT_UNTIL_CHOICES.find((row) => row.value === value)?.label ?? value;

export type FusionTrade = {
  id: string; snapshotId: string; underlying: string; tradingDay: string; optionType: 'CE' | 'PE'; strike: number; expiry: string;
  lotSize: number; status: 'OPEN' | 'CLOSED'; entryAt: number; spotEntry: number; spotStop: number; spotTarget1: number; spotTarget2: number;
  premiumEntry: number; premiumHigh?: number; lastPrice?: number; lastSpot?: number; target1Done: boolean;
  /** The SL moved to the entry at TP1. */
  slTrail?: boolean;
  exitAt?: number; spotExit?: number; premiumExit?: number; exitReason?: 'TARGET' | 'STOP_LOSS' | 'BREAKEVEN' | 'SQUARE_OFF' | 'REVERSED';
  points?: number; pnl?: number; charges?: number; netPnl?: number;
  /** Open trades: result so far at the last price (1 lot, before charges). */
  livePoints?: number; livePnl?: number;
};
export type FusionTradeStats = {
  trades: number; wins: number; winRate: number; points: number; pnl: number; netPnl: number; targets: number; stops: number;
};

export const EXIT_LABEL: Record<string, string> = { TARGET: 'TP2', STOP_LOSS: 'Stop loss', BREAKEVEN: 'SL at entry', SQUARE_OFF: '3:15 close', REVERSED: 'Reversed' };

export type FusionOverview = {
  setting: FusionSetting; aiAvailable: boolean; dataAvailable: boolean; marketOpen: boolean;
  latest: FusionSnapshot[];
  timeline: Record<string, Array<{ at: number; score: number; decision: FusionDecision }>>;
  alerts: FusionSnapshot[];
  paper: { open: FusionTrade[]; recent: FusionTrade[]; stats: { today: FusionTradeStats; month: FusionTradeStats; all: FusionTradeStats } };
};

export const fusionFetch = <T>(path: string, token: string, method = 'GET', body?: unknown) =>
  indiaFetch<T>(path ? `fusion/${path}` : 'fusion', token, method, body);

export const FUSION_INDICES = ['NIFTY', 'BANKNIFTY', 'SENSEX'] as const;

export const decisionLabel = (decision: FusionDecision) => (decision === 'BUY_CE' ? 'BUY CE' : decision === 'BUY_PE' ? 'BUY PE' : 'WAIT');

/** IST clock time of epoch seconds, e.g. 11:35. */
export const fusionTime = (at: number) =>
  new Date(at * 1000).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

/** IST day and time of epoch seconds, e.g. 24 Dec, 11:35. */
export const fusionDayTime = (at: number) =>
  new Date(at * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

/** A backtest of the agent on past candles (technical part only), run in the background. */
export type FusionBacktestStats = FusionTradeStats & {
  profitFactor: number | null; maxDrawdown: number; avgR: number; target1Hits: number; reversed: number; squareOff: number; charges: number;
};
export type FusionBacktestGroup = { name: string; stats: FusionBacktestStats };
export type FusionBacktestTrade = {
  underlying: string; tradingDay: string; optionType: 'CE' | 'PE'; strike: number; entryAt: number; exitAt: number; spotEntry: number; spotExit: number;
  exitReason: 'TARGET' | 'STOP_LOSS' | 'BREAKEVEN' | 'SQUARE_OFF' | 'REVERSED'; target1At?: number; r: number; premiumEntry: number; premiumExit: number;
  premiumHigh: number; netPnl: number; score: number;
};
export type FusionBacktest = {
  _id: string; from: string; to: string; underlyings: string[]; alertUntil: AlertUntil; slTrail?: boolean;
  status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'; active: boolean; progress: number; error?: string;
  lotSizes?: Record<string, number>; summary?: FusionBacktestStats; byIndex?: FusionBacktestGroup[];
  months?: Array<{ month: string; trades: number; netPnl: number }>;
  /** Only when one backtest is read. */
  byHour?: FusionBacktestGroup[]; trades?: FusionBacktestTrade[];
};
