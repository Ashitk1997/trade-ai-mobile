import type { AdviceStrategy } from './result-advice';

export type ForexStrategyRow = AdviceStrategy & { running: boolean };

/**
 * Every forex strategy with the user's own result, also the ones without a closed trade. Traded first (best net on
 * top), then the running ones. The mobile app has the same file: change both.
 */
export function forexStrategyRows(names: Record<string, string>, traded: AdviceStrategy[], runningIds: string[]): ForexStrategyRow[] {
  const results = new Map(traded.map((row) => [row.id, row]));
  const running = new Set(runningIds.filter(Boolean));
  const ids = new Set([...Object.keys(names), ...results.keys(), ...running]);
  return [...ids]
    .map((id) => ({
      ...(results.get(id) ?? { id, name: names[id] ?? id, trades: 0, wins: 0, winRate: 0, net: 0, profitFactor: null }),
      running: running.has(id),
    }))
    .sort((a, b) => Number(b.trades > 0) - Number(a.trades > 0) || b.net - a.net || Number(b.running) - Number(a.running) || a.name.localeCompare(b.name));
}
