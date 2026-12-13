import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

/** One row of the signed-in user's symbol list (owner master list + the user's own switches). */
export type SymbolAccessRow = { symbol: string; ownerEnabled: boolean; enabled: boolean };
export type SymbolAccess = { symbols: SymbolAccessRow[]; enabled: string[] };

const EMPTY: SymbolAccess = { symbols: [], enabled: [] };
const CACHE_MS = 30_000;

let cache: { data: SymbolAccess; at: number } | null = null;
let inflight: Promise<SymbolAccess> | null = null;
const listeners = new Set<(data: SymbolAccess) => void>();

export function publishSymbols(data: SymbolAccess) {
  cache = { data, at: Date.now() };
  for (const listener of listeners) listener(data);
}

export function loadSymbols(token: string | null, force = false): Promise<SymbolAccess> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.data);
  if (!inflight) {
    inflight = apiFetch<Partial<SymbolAccess>>('/api/v1/symbols', { token, skipLoader: true })
      .then((body) => {
        const data = { symbols: body.symbols ?? [], enabled: body.enabled ?? [] };
        publishSymbols(data);
        return data;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export async function setMySymbol(token: string | null, symbol: string, enabled: boolean): Promise<SymbolAccess> {
  const body = await apiFetch<Partial<SymbolAccess>>('/api/v1/symbols/me', {
    token,
    method: 'PATCH',
    body: JSON.stringify({ symbol, enabled }),
  });
  const data = { symbols: body.symbols ?? [], enabled: body.enabled ?? [] };
  publishSymbols(data);
  return data;
}

export function useSymbolAccess() {
  const { token } = useAuth();
  const [data, setData] = useState<SymbolAccess>(cache?.data ?? EMPTY);
  const [loaded, setLoaded] = useState(Boolean(cache));
  useEffect(() => {
    const listener = (next: SymbolAccess) => {
      setData(next);
      setLoaded(true);
    };
    listeners.add(listener);
    if (token) void loadSymbols(token).then(listener).catch(() => setLoaded(true));
    return () => {
      listeners.delete(listener);
    };
  }, [token]);
  return { ...data, loaded };
}

export function symbolKey(symbol: string): string {
  return symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const ALIASES: ReadonlyArray<[string, string]> = [
  ['GOLD', 'XAUUSD'],
  ['SILVER', 'XAGUSD'],
];

/** The list row a typed symbol belongs to (XAUUSDm → XAUUSD), or null when it is not listed. */
export function matchListedSymbol(input: string, rows: readonly SymbolAccessRow[]): SymbolAccessRow | null {
  const key = symbolKey(input);
  if (!key) return null;
  let best: SymbolAccessRow | null = null;
  for (const row of rows) {
    const rowKey = symbolKey(row.symbol);
    if (!rowKey) continue;
    if (rowKey === key) return row;
    if (key.startsWith(rowKey) && rowKey.length > (best ? symbolKey(best.symbol).length : 0)) best = row;
  }
  if (best) return best;
  for (const [prefix, target] of ALIASES) {
    if (key.startsWith(prefix)) return rows.find((row) => symbolKey(row.symbol) === target) ?? null;
  }
  return null;
}

/** Message when the typed symbol is switched off, else null (unlisted symbols are allowed). */
export function symbolDisabledNote(input: string, rows: readonly SymbolAccessRow[]): string | null {
  const row = matchListedSymbol(input, rows);
  if (!row || row.enabled) return null;
  return row.ownerEnabled
    ? `${row.symbol} is turned off in Profile → My symbols. New trades will be refused.`
    : `${row.symbol} is disabled by the platform owner. New trades will be refused.`;
}
