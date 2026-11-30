export type PositionProfitRow = {
  accountId: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  profit?: number;
};

export function normalizeSymbolKey(symbol: string): string {
  const s = symbol.trim().toUpperCase();
  return s.replace(/\..*$/, '').replace(/M$/i, '');
}

export type ProfitAnchor = { mark: number; profit: number };

export function estimatePositionProfit(
  row: PositionProfitRow,
  anchor: ProfitAnchor,
  tick: { bid: number; ask: number },
): number {
  const mark = row.side === 'BUY' ? tick.bid : tick.ask;
  const entryDrift = anchor.mark - row.priceOpen;
  if (Math.abs(entryDrift) > 1e-9) {
    const slope = anchor.profit / entryDrift;
    return anchor.profit + (mark - anchor.mark) * slope;
  }
  const contract = guessContractSize(row.symbol);
  const move = row.side === 'BUY' ? mark - row.priceOpen : row.priceOpen - mark;
  return move * row.volume * contract;
}

function guessContractSize(symbol: string): number {
  const key = normalizeSymbolKey(symbol);
  if (key.startsWith('XAU') || key.startsWith('GOLD')) return 100;
  if (key.length === 6) return 100_000;
  return 1;
}