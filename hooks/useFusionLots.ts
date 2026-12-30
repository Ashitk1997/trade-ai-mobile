import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { apiFetch } from '@/lib/api';

type FusionSettings = { mt5AutoTradeEnabled?: boolean; mt5AutoTradeAccounts?: { accountId: string; volume: number }[] };

/** Lots by account id where Fusion AI Agent auto trade runs. It has its own settings, so the strategy sessions do not show it. */
export function useFusionLots(token?: string | null): Record<string, number> {
  const [lots, setLots] = useState<Record<string, number>>({});
  useFocusEffect(useCallback(() => {
    if (!token) return undefined;
    let left = false;
    apiFetch<FusionSettings>('/fusion-agent/settings', { token, skipLoader: true })
      .then((settings) => {
        const rows = settings.mt5AutoTradeEnabled ? settings.mt5AutoTradeAccounts ?? [] : [];
        if (!left) setLots(Object.fromEntries(rows.map((row) => [row.accountId, row.volume])));
      })
      .catch(() => undefined); // Only a badge: the page works without it.
    return () => { left = true; };
  }, [token]));
  return lots;
}
