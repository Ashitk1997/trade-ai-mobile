/** What a backtest offers: minutes, or MT5 codes for the hours and the day. */
export const BACKTEST_TIMEFRAMES = [
  { value: 1, label: 'M1' }, { value: 5, label: 'M5' }, { value: 15, label: 'M15' },
  { value: 16385, label: 'H1' }, { value: 16388, label: 'H4' }, { value: 16408, label: 'D1' },
] as const;

/** MT5 timeframe for chart / auto-trade when strategy pins the chart TF. */
export function defaultTimeframeForStrategy(id: string): number {
  if (id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP' || id === 'GOLD_SCALP_2H4') return 16388;
  if (id === 'GOLD_SCALP_H1' || id === 'XAUUSD_MRPC_SWING') return 16385;
  if (id === 'XAUUSD_MRPC_SWING_H4') return 16388;
  if (id === 'GOLD_SCALP_M5' || id === 'XAUUSD_MRPC_SCALP') return 5;
  if (id === 'XAUUSD_SESSION_BREAKOUT' || id === 'BREAKOUT_RETEST_FIB' || id === 'PDH_PDL_FVG_FIB' || id === 'PDH_PDL_BREAKOUT_FVG' || id === 'PDH_PDL_MID_SWEEP' || id === 'ICHIMOKU_CLOUD' || id === 'FVG_IFVG' || id === 'GOLD_EMA_40_75') return 15;
  return 5;
}

/** The strategy's own timeframe, with which a backtest starts. */
export function backtestTimeframeForStrategy(id: string): number {
  if (id === 'MSM_SCALP') return 1;
  if (id === 'SMC_GOLD_PRO' || id === 'SMC_GOLD_CHALLENGE' || id === 'SMART_SR_BREAKOUT') return 15;
  return defaultTimeframeForStrategy(id);
}

/** Live these run only on their own timeframe; a backtest may use any. */
export function hasFixedLiveTimeframe(id: string): boolean {
  return id.startsWith('GOLD_SCALP') || id.startsWith('XAUUSD_MRPC_') || id.startsWith('PDH_PDL_') || id.startsWith('SMC_GOLD_') || id === 'MTF_TREND_FOLLOWING' || id === 'GOLD_EMA_40_75';
}

export function strategyUsesFixedChartTimeframe(id: string): boolean {
  return (
    id === 'GOLD_SCALP'
    || id === 'GOLD_SCALP_SWEEP'
    || id === 'GOLD_SCALP_2H4'
    || id === 'GOLD_SCALP_H1'
    || id === 'GOLD_SCALP_M5'
    || id === 'XAUUSD_MRPC_SCALP'
    || id === 'XAUUSD_MRPC_SWING'
    || id === 'XAUUSD_MRPC_SWING_H4'
    || id === 'XAUUSD_SESSION_BREAKOUT'
    || id === 'BREAKOUT_RETEST_FIB'
    || id === 'PDH_PDL_FVG_FIB'
    || id === 'PDH_PDL_BREAKOUT_FVG' || id === 'PDH_PDL_MID_SWEEP'
  );
}

export function chartTimeframeForStrategy(id: string, manualTf: number): number {
  return strategyUsesFixedChartTimeframe(id) ? defaultTimeframeForStrategy(id) : manualTf;
}