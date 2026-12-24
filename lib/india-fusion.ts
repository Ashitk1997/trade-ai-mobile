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
  enabled: boolean; underlyings: string[]; telegramChatId: string; aiExplain: boolean; alertUntil: AlertUntil; lastError: string;
};

/** When new alerts stop. 13:00 did best in the 6-month backtest. */
export const ALERT_UNTIL_CHOICES: Array<{ value: AlertUntil; label: string; hint: string }> = [
  { value: '13:00', label: '1:00 PM', hint: 'Best in backtest' },
  { value: '15:15', label: '3:15 PM', hint: 'Square-off' },
  { value: '15:30', label: '3:30 PM', hint: 'Market close' },
];
export const alertUntilLabel = (value: AlertUntil) => ALERT_UNTIL_CHOICES.find((row) => row.value === value)?.label ?? value;

export type FusionOverview = {
  setting: FusionSetting; aiAvailable: boolean; dataAvailable: boolean; marketOpen: boolean;
  latest: FusionSnapshot[];
  timeline: Record<string, Array<{ at: number; score: number; decision: FusionDecision }>>;
  alerts: FusionSnapshot[];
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
