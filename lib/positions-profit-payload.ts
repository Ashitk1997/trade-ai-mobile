/** Parse floating P/L from positions:profit WebSocket payloads. */
export function parsePositionProfitPayload(payload: Record<string, unknown>): number | undefined {
  for (const key of ['profit', 'floatingProfit', 'unrealizedProfit', 'pnl', 'PL']) {
    const raw = payload[key];
    if (raw === undefined || raw === null) continue;
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}