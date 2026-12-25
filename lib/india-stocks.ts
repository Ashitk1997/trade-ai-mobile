/** Client for the Nifty 500 watch and its Telegram alerts (Ichimoku Cloud), the API's /india/stocks routes. */

export type StockSide = 'BUY' | 'SELL';
export type StockView = {
  close: number; zone: 'ABOVE' | 'BELOW' | 'INSIDE';
  /** Why it counts as consolidation; missing when it trends. */
  range?: string;
  conversion: number; base: number; cloudTop: number; cloudBottom: number;
  signal?: { side: StockSide; barTime: number; entry: number; stopLoss: number; parts: number };
};
/** Results by calendar year at the last price; `years` are the five before this one, newest first, null when not listed all year. */
export type StockYear = { change?: number; years: Array<number | null>; high: number; low: number; fromHigh: number; fromLow: number };
export type StockRow = { symbol: string; name: string; industry: string; price?: number; changePercent?: number; view: StockView | null; year?: StockYear };
export type StockSignal = {
  symbol: string; side: StockSide; barTime: number; entry: number; stopLoss: number; parts: Array<{ part: string; price: number; time: number }>;
  exitReason?: 'CLOUD' | 'STOP_LOSS'; exitPrice?: number; exitTime?: number; percent?: number; open: boolean; seeded: boolean;
};
export type StockAlert = {
  timeframe: number; enabled: boolean; withSell: boolean; starredOnly: boolean; telegramChatId: string; lastError: string;
};
export type StocksOverview = {
  planAllowed: boolean; upstoxConfigured: boolean; telegramConfigured: boolean; timeframes: number[]; timeframe: number;
  /** Epoch seconds: start of the newest candle, when it was read, and when the prices were. */
  barTime: number; updatedAt: number; pricesAt: number;
  loading: { loaded: number; total: number; error: string };
  defaultChatId: string; stars: string[]; alerts: StockAlert[]; stocks: StockRow[]; signals: StockSignal[];
};
export type StockCandle = {
  time: number; open: number; high: number; low: number; close: number;
  conversion: number | null; base: number | null; cloudA: number | null; cloudB: number | null;
};
export type StockChart = { symbol: string; timeframe: number; candles: StockCandle[]; signals: Omit<StockSignal, 'symbol' | 'parts' | 'seeded'>[] };

export type StockFilter = 'all' | 'buy' | 'sell' | 'above' | 'range' | 'star' | 'up' | 'down' | 'high' | 'low';
export const STOCK_FILTERS: Array<[StockFilter, string]> = [
  ['all', 'All'], ['buy', 'BUY running'], ['above', 'Above cloud'], ['range', 'Consolidation'], ['sell', 'Weak (SELL)'], ['star', 'Starred'],
];

export const YEAR_FILTERS: Array<[StockFilter, string]> = [
  ['all', 'All'], ['up', 'Up this year'], ['down', 'Down this year'], ['high', 'Near 52W high'], ['low', 'Near 52W low'], ['star', 'Starred'],
];
export type YearSort = 'up' | 'down' | 'name';
export const YEAR_SORTS: Array<[YearSort, string]> = [['up', 'Biggest gain first'], ['down', 'Biggest fall first'], ['name', 'A to Z']];
/** The names the API gives a week, a month and a year. The year has results only, no cloud and no signals. */
export const WEEK_TF = 10_080;
export const MONTH_TF = 43_200;
export const YEAR_TF = 525_600;
/** Percent from the 52-week high or low that still counts as near. */
const NEAR = 5;

export type StockExport = { list: 'watch' | 'signals'; timeframe: number; filter?: StockFilter; search?: string; industry?: string; sort?: YearSort };
/** The API path of the list as a file, with the filters of the page. */
export function stockExportPath({ timeframe, search = '', industry = '', ...rest }: StockExport, format: string): string {
  const query = { ...rest, timeframe: String(timeframe), format, ...(search.trim() ? { search: search.trim() } : {}), ...(industry ? { industry } : {}) };
  return `stocks/export?${Object.entries(query).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}`;
}

const NAMES: Record<number, string> = { 60: '1h', 1440: '1D', [WEEK_TF]: '1W', [MONTH_TF]: '1M', [YEAR_TF]: '1Y' };
export const timeframeName = (timeframe: number) => NAMES[timeframe] ?? `${timeframe}m`;
export const rupees = (value?: number) => (value === undefined ? '—' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
export const percentText = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}%`;
/** A candle's time in India; day candles without a clock, weeks (their Monday) and months with the year. */
export const candleTime = (time: number, timeframe: number) => new Date(time * 1000).toLocaleString('en-IN', {
  timeZone: 'Asia/Kolkata', month: 'short', ...(timeframe === MONTH_TF ? {} : { day: '2-digit' }),
  ...(timeframe === WEEK_TF || timeframe === MONTH_TF ? { year: 'numeric' } : timeframe >= 1440 ? {} : { hour: '2-digit', minute: '2-digit' }),
});

/** Percent for (or against) a running signal at the last price. */
export function sinceEntry(row: StockRow): number | undefined {
  const signal = row.view?.signal;
  if (!signal || row.price === undefined) return undefined;
  return (row.price / signal.entry - 1) * 100 * (signal.side === 'BUY' ? 1 : -1);
}

const matches = (row: StockRow, filter: StockFilter, stars: Set<string>) => {
  if (filter === 'all') return true;
  if (filter === 'star') return stars.has(row.symbol);
  if (filter === 'up') return (row.year?.change ?? 0) > 0;
  if (filter === 'down') return (row.year?.change ?? 0) < 0;
  if (filter === 'high') return Boolean(row.year && row.year.fromHigh >= -NEAR);
  if (filter === 'low') return Boolean(row.year && row.year.fromLow <= NEAR);
  if (filter === 'above') return row.view?.zone === 'ABOVE' && !row.view.range;
  if (filter === 'range') return Boolean(row.view && (row.view.range || row.view.zone === 'INSIDE'));
  return row.view?.signal?.side === (filter === 'buy' ? 'BUY' : 'SELL');
};
export const countStocks = (rows: StockRow[], filter: StockFilter, stars: Set<string>) => rows.filter((row) => matches(row, filter, stars)).length;

/** Newest signals first, then by symbol. */
export function pickStocks(rows: StockRow[], filter: StockFilter, stars: Set<string>, search: string, industry = ''): StockRow[] {
  const text = search.trim().toLowerCase();
  return rows
    .filter((row) => matches(row, filter, stars) && (!industry || row.industry === industry)
      && (!text || row.symbol.toLowerCase().includes(text) || row.name.toLowerCase().includes(text)))
    .sort((a, b) => (b.view?.signal?.barTime ?? 0) - (a.view?.signal?.barTime ?? 0) || a.symbol.localeCompare(b.symbol));
}

/** The page of the years: by this year's result, a stock without one last. */
export function pickYears(rows: StockRow[], filter: StockFilter, stars: Set<string>, search: string, industry = '', sort: YearSort = 'up'): StockRow[] {
  const listed = pickStocks(rows, filter, stars, search, industry);
  const value = ({ year }: StockRow) => (sort === 'name' ? 0 : year?.change === undefined ? Infinity : year.change * (sort === 'up' ? -1 : 1));
  return listed.sort((a, b) => (value(a) === value(b) ? a.symbol.localeCompare(b.symbol) : value(a) - value(b)));
}

export function stockStatus(view: StockView | null): { label: string; tone: 'good' | 'bad' | 'neutral' | 'warn' } {
  if (!view) return { label: 'Not enough candles', tone: 'neutral' };
  if (view.range || view.zone === 'INSIDE') return { label: 'Consolidation', tone: 'warn' };
  return view.zone === 'ABOVE' ? { label: 'Above cloud', tone: 'good' } : { label: 'Below cloud', tone: 'bad' };
}

export function signalResult(s: StockSignal): string {
  if (s.open) return s.parts.length ? `${s.parts.length}/3 booked · open` : 'Open';
  return s.exitReason === 'STOP_LOSS' ? 'Stop loss' : s.exitReason === 'CLOUD' ? 'Back at the cloud' : 'Left the index';
}
