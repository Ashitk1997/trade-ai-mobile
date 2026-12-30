/** One year of a strategy in the backtest (API /strategy-performance/year). */
export type YearResult = {
  strategyId: string;
  /** Index or symbol. */
  market: string;
  timeframe: string;
  /** `from` is later than a year ago when the broker has no older candles for the timeframe. */
  from: string;
  to: string;
  trades: number;
  winRate: number;
  profitFactor: number | null;
  net: number;
  maxDrawdown: number;
  unit: 'points' | 'pips';
  /** Rupees for 2 lots after charges (estimate), or dollars for 0.01 lot. */
  money?: number;
  currency: 'INR' | 'USD';
  /** The same trades followed on smaller candles, after the spread. Forex only. */
  realistic?: { trades: number; winRate: number; net: number; money?: number };
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayText = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1] ?? ''} ${day.slice(0, 4)}`;
const sign = (value: number) => (value < 0 ? '−' : value > 0 ? '+' : '');

export const netText = (row: YearResult) => `${sign(row.net)}${Math.abs(Math.round(row.net)).toLocaleString('en-IN')} ${row.unit === 'points' ? 'pts' : 'pips'}`;
export const moneyText = (row: Pick<YearResult, 'money' | 'currency'>) => (row.money === undefined ? '' : row.currency === 'INR'
  ? `${sign(row.money)}₹${Math.abs(Math.round(row.money)).toLocaleString('en-IN')}`
  : `${sign(row.money)}$${Math.abs(Math.round(row.money)).toLocaleString('en-US')}`);

/** How long the result covers: "1 year", or less when the broker has no older candles ("13 days", "2 months"). */
export function periodText(row: YearResult): string {
  const days = Math.round((Date.parse(row.to) - Date.parse(row.from)) / 86_400_000) + 1;
  if (days >= 330) return '1 year';
  return days < 45 ? `${days} days` : `${Math.round(days / 30.4)} months`;
}

export const datesText = (row: YearResult) => `${dayText(row.from)} to ${dayText(row.to)}`;

/** All markets of one strategy together. Money only when every market has it. Null without a trade. */
export function yearTotal(rows: YearResult[]): { trades: number; winRate: number; money?: number } | null {
  const trades = rows.reduce((sum, row) => sum + row.trades, 0);
  if (!trades) return null;
  return {
    trades,
    winRate: rows.reduce((sum, row) => sum + row.trades * row.winRate, 0) / trades,
    ...(rows.every((row) => row.money !== undefined) ? { money: rows.reduce((sum, row) => sum + (row.money ?? 0), 0) } : {}),
  };
}

export type YearSort = 'default' | 'win-high' | 'win-low' | 'pnl-high' | 'pnl-low';
export const YEAR_SORTS: { value: YearSort; label: string }[] = [
  { value: 'default', label: 'Default order' },
  { value: 'win-high', label: 'Win rate: high to low' },
  { value: 'win-low', label: 'Win rate: low to high' },
  { value: 'pnl-high', label: 'P&L: high to low' },
  { value: 'pnl-low', label: 'P&L: low to high' },
];

/** Strategies by win rate or by P&L in money, all their markets together. Those without a result stay last. */
export function sortByYear<T extends { id: string }>(strategies: T[], results: YearResult[] | null, currency: YearResult['currency'], sort: YearSort): T[] {
  if (sort === 'default' || !results) return strategies;
  const by = new Map(strategies.map(({ id }) => {
    const total = yearTotal(results.filter((row) => row.strategyId === id && row.currency === currency));
    return [id, sort.startsWith('win') ? total?.winRate : total?.money];
  }));
  return [...strategies].sort((a, b) => {
    const [x, y] = [by.get(a.id), by.get(b.id)];
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined);
    return sort.endsWith('high') ? y - x : x - y;
  });
}

/** Said once above the strategies: what the numbers are, and what to be careful about. */
export const YEAR_NOTES: Record<YearResult['currency'], string> = {
  INR: 'Each card shows the backtest of the last year with default settings. ₹ is for 2 lots after charges, from calculated option prices: real option results are usually lower. Index points are exact.',
  USD: 'Each card shows the backtest of the last year with default settings, or of a shorter time where the broker has no older candles. $ is for 0.01 lot before spread and costs: auto trade usually earns less. The Realistic line follows the same trades on smaller candles and pays the spread. USDJPY is counted at 150 yen a dollar.',
};
