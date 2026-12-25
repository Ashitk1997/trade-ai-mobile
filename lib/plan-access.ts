import { useEffect, useState } from 'react';

import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';

/** Feature keys granted by plans / add-ons (same list as the API's plan-features.ts). */
export type PlanFeature =
  | 'auto_trade'
  | 'telegram_signals'
  | 'telegram_auto_trade'
  | 'candlestick'
  | 'india_candlestick'
  | 'india_auto_trade'
  | 'india_fusion'
  | 'fusion_agent'
  | 'multi_trade'
  | 'backtest'
  | 'reports';

export const PLAN_FEATURE_LABELS: Record<PlanFeature, string> = {
  auto_trade: 'Strategies & Forex Auto Trade',
  telegram_signals: 'Telegram group signals',
  telegram_auto_trade: 'Telegram signal → auto-trade',
  candlestick: 'Candlestick strategies',
  india_candlestick: 'India Index Strategies alerts',
  india_auto_trade: 'India auto trade',
  india_fusion: 'India Fusion AI agent',
  fusion_agent: 'Fusion AI agent',
  multi_trade: 'Multi-account trade',
  backtest: 'Backtest',
  reports: 'Reports',
};

export function isPlanFeature(value: unknown): value is PlanFeature {
  return typeof value === 'string' && value in PLAN_FEATURE_LABELS;
}

/** Which feature a screen needs, by tab name or menu route. Screens not listed are always open. */
export const SCREEN_FEATURE: Partial<Record<string, PlanFeature>> = {
  strategies: 'auto_trade',
  'auto-trade': 'auto_trade',
  'manual-trade': 'multi_trade',
  '/(menu)/telegram-auto-trade': 'telegram_signals',
  // The list is open (it shows the plan offer); a strategy's own alerts screen needs the forex alerts plan.
  '/(menu)/forex-strategy': 'candlestick',
  '/(menu)/india-strategies': 'india_candlestick',
  '/(menu)/india-stocks': 'india_candlestick',
  '/(menu)/fusion-agent': 'fusion_agent',
  '/(menu)/backtest': 'backtest',
  '/(menu)/reports': 'reports',
};

export type PlanAccess = {
  loaded: boolean;
  enforced: boolean;
  features: PlanFeature[];
  /** India auto trade is open to customers (admins see its menu link anyway). */
  indiaOpen: boolean;
  /** India auto trade is sold separately, so it is locked without a paid plan also when plans are not enforced. */
  indiaLocked: boolean;
  /** Only what a running paid plan or add-on grants (not the free trial). */
  paidFeatures: PlanFeature[];
  /** True when the feature is usable (always true until loaded, when not enforced, or for super admin). */
  allows: (feature: PlanFeature | undefined) => boolean;
};

type SubscriptionPayload = {
  features?: PlanFeature[];
  paidFeatures?: PlanFeature[];
  indiaOpen?: boolean;
  featureAccessEnforced?: boolean;
};

let cache: { at: number; token: string; data: SubscriptionPayload } | null = null;
const CACHE_MS = 60_000;
const listeners = new Set<() => void>();

/**
 * The signed-in customer's plan access, from GET /billing/subscription.
 * Fails open: if billing cannot be read nothing is shown as locked (the API still enforces).
 */
export function usePlanAccess(): PlanAccess {
  const { token, user } = useAuth();
  const fresh = (t: string | null) => (cache && t && cache.token === t && Date.now() - cache.at < CACHE_MS ? cache.data : null);
  const [data, setData] = useState<SubscriptionPayload | null>(fresh(token));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }
    const cached = fresh(token);
    if (cached) {
      setData(cached);
      return;
    }
    let active = true;
    apiFetch<SubscriptionPayload>('/billing/subscription', { token, skipLoader: true })
      .then((payload) => {
        if (!active || !payload) return;
        cache = { at: Date.now(), token, data: payload };
        setData(payload);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, version]);

  const enforced = Boolean(data?.featureAccessEnforced) && user?.role !== 'super_admin';
  const features = data?.features ?? [];
  return {
    loaded: data !== null,
    enforced,
    features,
    indiaOpen: Boolean(data?.indiaOpen),
    indiaLocked: Boolean(data?.paidFeatures && !data.paidFeatures.includes('india_auto_trade')),
    paidFeatures: data?.paidFeatures ?? [],
    allows: (feature) => !feature || !enforced || features.includes(feature),
  };
}

/** Drop the cached subscription (after a purchase or plan change) and refresh open screens. */
export function invalidatePlanAccess() {
  cache = null;
  for (const fn of listeners) fn();
}
