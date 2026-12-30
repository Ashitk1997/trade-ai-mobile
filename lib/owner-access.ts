import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';

/** What the platform owner opened for the signed-in user. Strategy keys look like "FOREX:GOLD_SCALP". */
type OwnerAccess = { owner: boolean; telegramSettings: boolean; hiddenStrategies: string[] };

const CACHE_MS = 30_000;
let cache: { token: string; data: OwnerAccess; at: number } | null = null;
let inflight: { token: string; load: Promise<OwnerAccess> } | null = null;

function loadOwnerAccess(token: string): Promise<OwnerAccess> {
  if (cache?.token === token && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.data);
  if (inflight?.token !== token) {
    const load = apiFetch<OwnerAccess>('/api/v1/access', { token, skipLoader: true })
      .then((data) => {
        cache = { token, data, at: Date.now() };
        return data;
      })
      .finally(() => {
        if (inflight?.load === load) inflight = null;
      });
    inflight = { token, load };
  }
  return inflight!.load;
}

/**
 * `telegram`: may this user see and change Telegram group settings (closed until the answer is known).
 * `allows`: is the strategy open for this user (the server refuses closed ones as well).
 */
export function useOwnerAccess() {
  const { token } = useAuth();
  const [data, setData] = useState<OwnerAccess | null>(token && cache?.token === token ? cache.data : null);
  useEffect(() => {
    let live = true;
    if (!token) setData(null);
    else void loadOwnerAccess(token).then((next) => { if (live) setData(next); }).catch(() => undefined);
    return () => { live = false; };
  }, [token]);
  return useMemo(() => {
    const hidden = new Set(data?.hiddenStrategies ?? []);
    return {
      telegram: data?.telegramSettings ?? false,
      allows: (market: 'FOREX' | 'INDIA', id: string) => !hidden.has(`${market}:${id}`),
    };
  }, [data]);
}
