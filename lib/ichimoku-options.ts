/** Settings of Ichimoku Cloud that the user can change: India auto trade and backtest, forex auto trade and backtest. */

export type IchimokuInput = {
  tradeSide: 'BOTH' | 'BUY' | 'SELL';
  /** As typed; 0 or empty = no limit. */
  maxTradesPerDay: string;
};
/** As the India API saves them; missing = the strategy's own rule. */
export type StrategyOptions = Partial<Omit<IchimokuInput, 'maxTradesPerDay'>> & { maxTradesPerDay?: number };

export const ICHIMOKU_ID = 'ICHIMOKU_CLOUD';
export const ICHIMOKU_DEFAULT: IchimokuInput = { tradeSide: 'BOTH', maxTradesPerDay: '0' };
/** The forex engine takes numbers only. */
const SIDES = ['BOTH', 'BUY', 'SELL'] as const;
export const ICHIMOKU_PARAM_KEYS = ['tradeSide', 'maxTradesPerDay'];

/** For India requests. */
export const toOptions = (input: IchimokuInput): StrategyOptions => ({ ...input, maxTradesPerDay: Number(input.maxTradesPerDay) || 0 });
export const fromOptions = (row: StrategyOptions): IchimokuInput => ({
  tradeSide: row.tradeSide ?? 'BOTH',
  maxTradesPerDay: String(row.maxTradesPerDay ?? 0),
});

/** For forex strategy parameters. */
export const toParams = (input: IchimokuInput): Record<string, number> => ({
  tradeSide: SIDES.indexOf(input.tradeSide),
  maxTradesPerDay: Number(input.maxTradesPerDay) || 0,
});
export const fromParams = (params: Record<string, string | number | undefined>): IchimokuInput => ({
  tradeSide: SIDES[Number(params.tradeSide ?? 0)] ?? 'BOTH',
  maxTradesPerDay: String(params.maxTradesPerDay ?? 0),
});

/** What differs from the strategy's own rules, for lists; '' when nothing does. */
export const changedOptions = (row: StrategyOptions) => [
  row.tradeSide === 'BUY' ? 'BUY only' : row.tradeSide === 'SELL' ? 'SELL only' : '',
  row.maxTradesPerDay ? `max ${row.maxTradesPerDay} a day` : '',
].filter(Boolean).join(' · ');
