export type TickStreamTarget = { accountId: string; symbol: string };

export function dedupeTickStreamTargets(targets: TickStreamTarget[]): TickStreamTarget[] {
  const out: TickStreamTarget[] = [];
  const seen = new Set<string>();
  for (const t of targets) {
    if (!t.accountId || !t.symbol?.trim()) continue;
    const key = `${t.accountId}:${t.symbol.trim().toUpperCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ accountId: t.accountId, symbol: t.symbol.trim() });
  }
  return out;
}