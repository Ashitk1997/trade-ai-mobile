export function formatLots(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function parseCloseLotsInput(raw: string, openLots: number): number | null {
  const t = raw.trim().toLowerCase();
  if (!t || t === 'full' || t === 'all' || t === '100%') return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= openLots - 0.000_5) return 0;
  if (n < 0.01) return null;
  return Math.round(n * 100) / 100;
}

export function partialPercentOf(openLots: number, percent: number): string {
  const v = Math.max(0.01, Math.round(openLots * percent * 100) / 100);
  if (v >= openLots) return formatLots(openLots);
  return formatLots(v);
}