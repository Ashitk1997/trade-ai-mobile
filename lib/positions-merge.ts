import type { OpenPositionRow } from '@/components/open-positions';

function rowKey(row: Pick<OpenPositionRow, 'accountId' | 'ticket'>) {
  return `${row.accountId}:${row.ticket}`;
}

function asRow(payload: Record<string, unknown>, existing?: OpenPositionRow): OpenPositionRow | null {
  const accountId = String(payload.accountId ?? existing?.accountId ?? '');
  const ticket = Number(payload.ticket ?? existing?.ticket ?? 0);
  const symbol = String(payload.symbol ?? existing?.symbol ?? '').trim();
  const side = payload.side === 'SELL' ? 'SELL' : payload.side === 'BUY' ? 'BUY' : existing?.side;
  const volume = Number(payload.volume ?? existing?.volume ?? 0);
  const priceOpen = Number(payload.priceOpen ?? existing?.priceOpen ?? 0);
  if (!accountId || !ticket || !symbol || !side || volume <= 0 || priceOpen <= 0) {
    return existing ?? null;
  }
  return {
    accountId,
    displayName: (payload.displayName as string | undefined) ?? existing?.displayName,
    brokerName: String(payload.brokerName ?? existing?.brokerName ?? ''),
    accountLogin: String(payload.accountLogin ?? existing?.accountLogin ?? ''),
    // Snapshot rows carry the account status; live-monitor rows do not (their account is connected).
    connectionStatus: typeof payload.connectionStatus === 'string' ? payload.connectionStatus : undefined,
    ticket,
    symbol,
    side,
    volume,
    priceOpen,
    stopLoss: payload.stopLoss !== undefined ? Number(payload.stopLoss) : existing?.stopLoss,
    takeProfit: payload.takeProfit !== undefined ? Number(payload.takeProfit) : existing?.takeProfit,
    profit: payload.profit !== undefined ? Number(payload.profit) : existing?.profit,
    currentPrice:
      payload.priceCurrent !== undefined
        ? Number(payload.priceCurrent)
        : payload.currentPrice !== undefined
          ? Number(payload.currentPrice)
          : existing?.currentPrice,
    priceSource: existing?.priceSource,
  };
}

export function replacePositionRowsForAccount(
  base: OpenPositionRow[],
  accountId: string,
  incoming: unknown[],
): OpenPositionRow[] {
  const scope = accountId.trim();
  if (!scope) return mergePositionRows(base, incoming);
  const withoutAccount = base.filter((row) => row.accountId !== scope);
  return mergePositionRows(withoutAccount, incoming);
}

export function patchPositionProfit(
  base: OpenPositionRow[],
  accountId: string,
  ticket: number,
  patch: { profit?: number; currentPrice?: number },
): OpenPositionRow[] {
  if (!accountId || !ticket) return base;
  let changed = false;
  const next = base.map((row) => {
    if (row.accountId !== accountId || row.ticket !== ticket) return row;
    changed = true;
    return {
      ...row,
      ...(patch.profit !== undefined ? { profit: patch.profit } : {}),
      ...(patch.currentPrice !== undefined ? { currentPrice: patch.currentPrice, priceSource: 'stream' as const } : {}),
    };
  });
  return changed ? next : base;
}

export function mergePositionRows(base: OpenPositionRow[], incoming: unknown[]): OpenPositionRow[] {
  const map = new Map(base.map((row) => [rowKey(row), row]));
  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    const payload = item as Record<string, unknown>;
    const key = `${String(payload.accountId ?? '')}:${Number(payload.ticket ?? 0)}`;
    const merged = asRow(payload, map.get(key));
    if (merged) map.set(rowKey(merged), merged);
  }
  return [...map.values()];
}

export function upsertPositionRow(base: OpenPositionRow[], payload: Record<string, unknown>): OpenPositionRow[] {
  const map = new Map(base.map((row) => [rowKey(row), row]));
  const key = `${String(payload.accountId ?? '')}:${Number(payload.ticket ?? 0)}`;
  const merged = asRow(payload, map.get(key));
  if (merged) map.set(rowKey(merged), merged);
  return [...map.values()];
}

export function removePositionRow(base: OpenPositionRow[], accountId: string, ticket: number): OpenPositionRow[] {
  return base.filter((row) => rowKey(row) !== `${accountId}:${ticket}`);
}

/** False only when the snapshot says the account is not connected (missing status = live row = connected). */
export function positionAccountConnected(row: { connectionStatus?: string }): boolean {
  return !row.connectionStatus || row.connectionStatus === 'CONNECTED';
}
