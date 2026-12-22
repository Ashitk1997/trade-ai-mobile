import { useSyncExternalStore } from 'react';

import { useAuth } from '@/context/AuthContext';
import { usePlanAccess, type PlanFeature } from '@/lib/plan-access';
import * as Storage from '@/lib/secure-storage';

/** Which market the Positions, Auto and Strategy tabs show. One choice for all of them, kept on the phone. */
export type Market = 'forex' | 'india';

const STORAGE_KEY = 'tab_market';
let current: Market = 'forex';
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!loaded) {
    loaded = true;
    void Storage.getItemAsync(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'india' && current !== 'india') {
          current = 'india';
          emit();
        }
      })
      .catch(() => undefined);
  }
  return () => {
    listeners.delete(fn);
  };
}

export function setMarket(market: Market) {
  loaded = true;
  if (market === current) return;
  current = market;
  emit();
  void Storage.setItemAsync(STORAGE_KEY, market).catch(() => undefined);
}

const FOREX_FEATURES: PlanFeature[] = [
  'auto_trade', 'telegram_signals', 'telegram_auto_trade', 'candlestick', 'fusion_agent', 'multi_trade', 'backtest', 'reports',
];
const INDIA_FEATURES: PlanFeature[] = ['india_auto_trade', 'india_candlestick'];

/**
 * What the app shows, by plan. both: a Forex | India switch on the Positions, Auto and Strategy tabs and both boxes on
 * Home. india: India only (no forex screens, no Multi tab, no Forex menu). forex: as before India came to the tabs.
 * India counts only from a running paid plan or add-on (it is never free) and only once it is open to customers;
 * forex from any forex feature of the plan. Admins get both. Until the plan is read: forex.
 */
export type MarketMode = 'forex' | 'india' | 'both';

export function useMarketMode(): MarketMode {
  const { user } = useAuth();
  const access = usePlanAccess();
  if (user?.role === 'admin' || user?.role === 'super_admin') return 'both';
  if (!access.loaded || !access.indiaOpen) return 'forex';
  const india = INDIA_FEATURES.some((feature) => access.paidFeatures.includes(feature));
  if (!india) return 'forex';
  return FOREX_FEATURES.some((feature) => access.features.includes(feature)) ? 'both' : 'india';
}

/** The market the Positions, Auto and Strategy tabs show: the switch's choice with both plans, else the only one. */
export function useMarket(): Market {
  const market = useSyncExternalStore(subscribe, () => current, () => current);
  const mode = useMarketMode();
  return mode === 'both' ? market : mode;
}
