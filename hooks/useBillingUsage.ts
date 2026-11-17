import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { BillingUsageResponse } from '@/lib/billing';

export function useBillingUsage() {
  const { token } = useAuth();
  const [data, setData] = useState<BillingUsageResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const row = await apiFetch<BillingUsageResponse>('/billing/usage', { token, skipLoader: true });
      setData(row);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, loading, refresh };
}