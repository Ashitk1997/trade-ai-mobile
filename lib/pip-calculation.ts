/** Mirror of trade-ai-web pip-calculation.ts */

export function normalizeSymbolPipKey(symbol: string): string {
  const s = symbol.trim().toUpperCase();
  return s.replace(/\..*$/, '').replace(/M$/i, '');
}

export function getPipSize(symbol: string): number {
  const key = normalizeSymbolPipKey(symbol);
  if (key.startsWith('XAU') || key.startsWith('GOLD')) return 0.1;
  if (key.startsWith('XAG') || key.startsWith('SILVER')) return 0.01;
  if (key.includes('JPY')) return 0.01;
  return 0.0001;
}

export function dollarsPerPipFromLots(volumeLots: number): number {
  if (!Number.isFinite(volumeLots) || volumeLots <= 0) return 0;
  return volumeLots * 10;
}

export function signedPipMove(
  symbol: string,
  fromPrice: number,
  toPrice: number,
  side: 'BUY' | 'SELL',
): number {
  const pip = getPipSize(symbol);
  if (!(pip > 0) || !Number.isFinite(fromPrice) || !Number.isFinite(toPrice)) return 0;
  const diff = toPrice - fromPrice;
  return (side === 'BUY' ? diff : -diff) / pip;
}

export function profitFromSignedPips(volumeLots: number, signedPips: number): number {
  return signedPips * dollarsPerPipFromLots(volumeLots);
}

export function priceDifferenceToPips(symbol: string, difference: number): number {
  const pip = getPipSize(symbol);
  if (!(pip > 0) || !Number.isFinite(difference)) return 0;
  return difference / pip;
}

export function pipRuleCaption(): string {
  return 'XAUUSD: 1 pip = 0.1 · 10 pips ≈ $1 per 0.01 lot';
}