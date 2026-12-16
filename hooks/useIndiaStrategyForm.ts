import { useState } from 'react';

import type { IndiaOverview, IndiaStrategy } from '@/lib/india-auto-trade';

/** Strategy, timeframe, lots and SL buffer of the two India forms, limited to what the chosen strategy supports. */
export function useIndiaStrategyForm({ strategies, timeframes }: IndiaOverview['options']) {
  const suggested = (strategy?: IndiaStrategy) => {
    const allowed = strategy?.timeframes ?? timeframes;
    return {
      timeframe: allowed.includes(15) ? 15 : allowed[0],
      lots: strategy?.evenLots ? '2' : '1',
      buffer: String(strategy?.defaultSlBuffer ?? 5),
    };
  };
  const find = (id: string) => strategies.find((s) => s.id === id);
  const [strategyId, setStrategyId] = useState(strategies[0]?.id ?? '');
  const [values, setValues] = useState(() => suggested(strategies[0]));
  const strategy = find(strategyId);
  const evenLots = strategy?.evenLots ?? false;

  return {
    ...values,
    strategyId,
    timeframes: strategy?.timeframes ?? timeframes,
    lotsLabel: evenLots ? 'Lots (2, 4, 6…)' : 'Lots',
    note: strategy?.expiryDayOnly?.length ? `${strategy.expiryDayOnly.join(', ')}: trades only on expiry day` : '',
    valid: /^[1-9]\d*$/.test(values.lots.trim()) && (!evenLots || Number(values.lots) % 2 === 0)
      && /^\d+(\.\d+)?$/.test(values.buffer.trim()),
    /** What the user typed is kept when the new strategy has the same suggested values. */
    setStrategyId: (id: string) => {
      const next = suggested(find(id));
      if (JSON.stringify(next) !== JSON.stringify(suggested(strategy))) setValues(next);
      setStrategyId(id);
    },
    setTimeframe: (timeframe: number) => setValues((current) => ({ ...current, timeframe })),
    setLots: (lots: string) => setValues((current) => ({ ...current, lots })),
    setBuffer: (buffer: string) => setValues((current) => ({ ...current, buffer })),
  };
}
