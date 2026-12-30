/** Settings of Ichimoku Cloud that the user can change: India auto trade and backtest, forex auto trade and backtest. */

import type { FvgInput } from './fvg-options';

export type IchimokuInput = {
  tradeSide: 'BOTH' | 'BUY' | 'SELL';
  /** India only, as typed: no trade when the SL is further away than this percent of the index; 0 = no limit. */
  maxStopPercent: string;
  /** As typed; 0 or empty = no limit. */
  maxTradesPerDay: string;
};
/** As the India API saves them; missing = the strategy's own rule. */
export type StrategyOptions = { /** Half sold at TP1, then the SL at the entry; missing = off. */ slTrail?: boolean; tradeSide?: IchimokuInput['tradeSide']; maxStopPercent?: number; maxTradesPerDay?: number; /** Target in R; 0 or missing = the strategy's own. */ targetR?: number; /** SL in index points; 0 or missing = the strategy's own. */ stopPoints?: number } & Partial<FvgInput>;

/** India target choices: R = entry to SL, in index points. */
export const TARGET_CHOICES = [0, 1, 2, 3, 4, 5].map((value) => ({ value, label: value ? `1:${value}` : 'Strategy default' }));

/** India SL choices in index points; any other number can be typed. */
export const STOP_CHOICES = [10, 15, 20, 25, 30, 40, 50, 75, 100];
/** '' = the strategy's own SL. */
export const stopValid = (value: string) => value.trim() === '' || (/^\d+(\.\d+)?$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 5000);
/** An at-the-money option moves about half as much as the index. */
const rupee = (points: number) => `≈ ₹${Math.round(points * 50) / 100}`;
/** The chosen SL and target as option premium; '' with the strategy's own SL. */
export const levelsNote = (stop: string, targetR = 0) => {
  const points = Number(stop);
  if (!stop.trim() || !stopValid(stop)) return '';
  return `SL ${points} pts ${rupee(points)} premium${targetR ? ` · target ${points * targetR} pts ${rupee(points * targetR)}` : ''}`;
};
/** A premium next to an index level. */
export const aboutPremium = (premium?: number) => (premium === undefined ? '' : ` (≈ ₹${premium})`);

export const ICHIMOKU_ID = 'ICHIMOKU_CLOUD';
export const ICHIMOKU_DEFAULT: IchimokuInput = { tradeSide: 'BOTH', maxStopPercent: '0.2', maxTradesPerDay: '0' };
/** The forex engine takes numbers only. */
const SIDES = ['BOTH', 'BUY', 'SELL'] as const;
export const ICHIMOKU_PARAM_KEYS = ['tradeSide', 'maxTradesPerDay'];

/** For India requests. */
export const toOptions = (input: IchimokuInput): StrategyOptions => ({
  tradeSide: input.tradeSide, maxStopPercent: Number(input.maxStopPercent) || 0, maxTradesPerDay: Number(input.maxTradesPerDay) || 0,
});
export const fromOptions = (row: StrategyOptions): IchimokuInput => ({
  tradeSide: row.tradeSide ?? 'BOTH',
  maxStopPercent: String(row.maxStopPercent ?? ICHIMOKU_DEFAULT.maxStopPercent),
  maxTradesPerDay: String(row.maxTradesPerDay ?? 0),
});

/** For forex strategy parameters. */
export const toParams = (input: IchimokuInput): Record<string, number> => ({
  tradeSide: SIDES.indexOf(input.tradeSide),
  maxTradesPerDay: Number(input.maxTradesPerDay) || 0,
});
export const fromParams = (params: Record<string, string | number | undefined>): IchimokuInput => ({
  ...ICHIMOKU_DEFAULT,
  tradeSide: SIDES[Number(params.tradeSide ?? 0)] ?? 'BOTH',
  maxTradesPerDay: String(params.maxTradesPerDay ?? 0),
});

/** What differs from the strategy's own rules, for lists, and the max SL when it was saved; '' without any. */
export const changedOptions = (row: StrategyOptions) => [
  row.tradeSide === 'BUY' ? 'BUY only' : row.tradeSide === 'SELL' ? 'SELL only' : '',
  row.maxStopPercent === undefined ? '' : row.maxStopPercent ? `max SL ${row.maxStopPercent}%` : 'no max SL',
  row.maxTradesPerDay ? `max ${row.maxTradesPerDay} a day` : '',
  row.enablePullback === false ? 'Pullback off' : '',
  row.enableBreakaway === false ? 'Breakaway off' : '',
  row.enableIfvg === false ? 'IFVG off' : '',
  row.stopPoints ? `SL ${row.stopPoints} pts` : '',
  row.targetR ? `target 1:${row.targetR}` : '',
  row.slTrail ? 'SL trail at TP1' : '',
].filter(Boolean).join(' · ');
