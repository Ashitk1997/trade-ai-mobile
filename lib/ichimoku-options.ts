/** Settings of Ichimoku Cloud that the user can change: India auto trade and backtest, forex auto trade and backtest. */

export type IchimokuInput = {
  /** Skip consolidation. */
  rangeFilter: boolean;
  /** The lagging line (Chikou) must be free of the candles around it and of the cloud. */
  strictLagging: boolean;
  tradeSide: 'BOTH' | 'BUY' | 'SELL';
  /** As typed; 0 or empty = no limit. */
  maxTradesPerDay: string;
};
/** As the India API saves them; missing = the strategy's own rule. */
export type StrategyOptions = Partial<Omit<IchimokuInput, 'maxTradesPerDay'>> & { maxTradesPerDay?: number };

export const ICHIMOKU_ID = 'ICHIMOKU_CLOUD';
export const ICHIMOKU_DEFAULT: IchimokuInput = { rangeFilter: true, strictLagging: true, tradeSide: 'BOTH', maxTradesPerDay: '0' };
/** The forex engine takes numbers only. */
const SIDES = ['BOTH', 'BUY', 'SELL'] as const;
export const ICHIMOKU_PARAM_KEYS = ['rangeFilter', 'strictLagging', 'tradeSide', 'maxTradesPerDay'];

/** For India requests. */
export const toOptions = (input: IchimokuInput): StrategyOptions => ({ ...input, maxTradesPerDay: Number(input.maxTradesPerDay) || 0 });
export const fromOptions = (row: StrategyOptions): IchimokuInput => ({
  rangeFilter: row.rangeFilter ?? true,
  strictLagging: row.strictLagging ?? true,
  tradeSide: row.tradeSide ?? 'BOTH',
  maxTradesPerDay: String(row.maxTradesPerDay ?? 0),
});

/** For forex strategy parameters. */
export const toParams = (input: IchimokuInput): Record<string, number> => ({
  rangeFilter: input.rangeFilter ? 1 : 0,
  strictLagging: input.strictLagging ? 1 : 0,
  tradeSide: SIDES.indexOf(input.tradeSide),
  maxTradesPerDay: Number(input.maxTradesPerDay) || 0,
});
export const fromParams = (params: Record<string, string | number | undefined>): IchimokuInput => ({
  rangeFilter: Number(params.rangeFilter ?? 1) !== 0,
  strictLagging: Number(params.strictLagging ?? 1) !== 0,
  tradeSide: SIDES[Number(params.tradeSide ?? 0)] ?? 'BOTH',
  maxTradesPerDay: String(params.maxTradesPerDay ?? 0),
});

/** What differs from the strategy's own rules, for lists; '' when nothing does. */
export const changedOptions = (row: StrategyOptions) => [
  row.rangeFilter === false ? 'no consolidation filter' : '',
  row.strictLagging === false ? 'no Chikou rule' : '',
  row.tradeSide === 'BUY' ? 'BUY only' : row.tradeSide === 'SELL' ? 'SELL only' : '',
  row.maxTradesPerDay ? `max ${row.maxTradesPerDay} a day` : '',
].filter(Boolean).join(' · ');
