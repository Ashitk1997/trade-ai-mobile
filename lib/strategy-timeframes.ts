/** MT5 timeframe for chart / auto-trade when strategy pins the chart TF. */
export function defaultTimeframeForStrategy(id: string): number {
  if (id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP' || id === 'GOLD_SCALP_2H4') return 16388;
  if (id === 'GOLD_SCALP_H1' || id === 'XAUUSD_MRPC_SWING') return 16385;
  if (id === 'XAUUSD_MRPC_SWING_H4') return 16388;
  if (id === 'GOLD_SCALP_M5' || id === 'XAUUSD_MRPC_SCALP') return 5;
  if (id === 'XAUUSD_SESSION_BREAKOUT' || id === 'BREAKOUT_RETEST_FIB' || id === 'PDH_PDL_FVG_FIB' || id === 'PDH_PDL_BREAKOUT_FVG' || id === 'PDH_PDL_MID_SWEEP' || id === 'ICHIMOKU_CLOUD') return 15;
  return 5;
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