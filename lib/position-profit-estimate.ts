import {
  dollarsPerPipFromLots,
  signedPipMove,
} from '@/lib/pip-calculation';

export type PositionProfitRow = {
  accountId: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  profit?: number;
};

export type ProfitAnchor = { mark: number; profit: number };

export function isPlausibleLiveMarkForPosition(
  row: Pick<PositionProfitRow, 'priceOpen'> & {
    priceCurrent?: number;
    stopLoss?: number;
    takeProfit?: number;
  },
  mark: number,
): boolean {
  if (!Number.isFinite(mark) || mark <= 0) return false;
  const open = row.priceOpen;
  if (!Number.isFinite(open) || open <= 0) return false;
  const refs = [open, row.priceCurrent, row.stopLoss, row.takeProfit].filter(
    (v): v is number => v !== undefined && Number.isFinite(v) && v > 0,
  );
  if (refs.length === 0) return false;
  const nearest = refs.reduce((best, v) => (Math.abs(mark - v) < Math.abs(mark - best) ? v : best));
  const rel = Math.abs(mark - nearest) / nearest;
  return rel <= 0.12;
}

export function extrapolateMt5FloatingProfit(
  row: Pick<PositionProfitRow, 'priceOpen' | 'profit'> & { priceCurrent?: number; currentPrice?: number },
  liveMark: number,
): number | undefined {
  if (row.profit === undefined || !Number.isFinite(row.profit)) return undefined;
  const brokerMark = row.currentPrice ?? row.priceCurrent;
  if (brokerMark === undefined || !Number.isFinite(brokerMark) || brokerMark <= 0) return row.profit;
  if (!Number.isFinite(liveMark) || liveMark <= 0) return row.profit;
  const anchorDrift = brokerMark - row.priceOpen;
  if (Math.abs(anchorDrift) < 1e-9) return row.profit;
  const slope = row.profit / anchorDrift;
  return row.profit + (liveMark - brokerMark) * slope;
}

export function estimatePositionProfit(
  row: PositionProfitRow,
  anchor: ProfitAnchor,
  tick: { bid: number; ask: number },
): number {
  const mark = row.side === 'BUY' ? tick.bid : tick.ask;
  if (!isPlausibleLiveMarkForPosition(row, mark)) return anchor.profit;

  const brokerMark =
    Number.isFinite(anchor.mark) && anchor.mark > 0 ? anchor.mark : row.priceOpen;
  const brokerProfit = Number.isFinite(anchor.profit) ? anchor.profit : 0;

  const pipsSinceBroker = signedPipMove(row.symbol, brokerMark, mark, row.side);
  const pipsOpenToBroker = signedPipMove(row.symbol, row.priceOpen, brokerMark, row.side);

  let dollarsPerPip = dollarsPerPipFromLots(row.volume);
  if (Math.abs(pipsOpenToBroker) > 1e-6) {
    dollarsPerPip = brokerProfit / pipsOpenToBroker;
  }

  if (Math.abs(pipsOpenToBroker) <= 1e-6 && Math.abs(pipsSinceBroker) <= 1e-6) {
    return brokerProfit;
  }

  return brokerProfit + pipsSinceBroker * dollarsPerPip;
}