export const MT5_ORDER_TYPE_OPTIONS = [
  { value: 'MARKET_BUY', label: 'Market — Buy' },
  { value: 'MARKET_SELL', label: 'Market — Sell' },
  { value: 'BUY_LIMIT', label: 'Buy limit' },
  { value: 'SELL_LIMIT', label: 'Sell limit' },
  { value: 'BUY_STOP', label: 'Buy stop' },
  { value: 'SELL_STOP', label: 'Sell stop' },
  { value: 'BUY_STOP_LIMIT', label: 'Buy stop limit' },
  { value: 'SELL_STOP_LIMIT', label: 'Sell stop limit' },
] as const;

export type Mt5OrderTypeValue = (typeof MT5_ORDER_TYPE_OPTIONS)[number]['value'];

export function orderNeedsEntryPrice(type: Mt5OrderTypeValue): boolean {
  return type !== 'MARKET_BUY' && type !== 'MARKET_SELL';
}

export function orderNeedsStopLimitPrice(type: Mt5OrderTypeValue): boolean {
  return type === 'BUY_STOP_LIMIT' || type === 'SELL_STOP_LIMIT';
}