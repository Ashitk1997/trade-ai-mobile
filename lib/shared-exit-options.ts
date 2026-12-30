/** Strategies whose auto trade takes the trades of the backtest (API: src/strategies/shared-exit.ts). */
const SHARED_ENTRY_STRATEGIES = new Set([
  'AI_MOMENTUM', 'EMA_CROSS', 'RSI_REVERSION', 'EMA_200_CROSS', 'LIQUIDITY_SWEEP', 'MSM_SCALP', 'SRR_SCALP',
  'SIDEWAYS_BREAKOUT', 'SIDEWAYS_BREAKOUT_V2', 'SIDEWAYS_BREAKOUT_V3', 'SILVER_BULLET', 'VOLATILITY_BREAKOUT',
  'RANGE_TRADING', 'BREAKOUT_RETEST_FIB', 'XAUUSD_SESSION_BREAKOUT', 'SMART_SR_BREAKOUT', 'MTF_TREND_FOLLOWING',
  'XAUUSD_MRPC_SCALP', 'XAUUSD_MRPC_SWING', 'XAUUSD_MRPC_SWING_H4', 'SMC_GOLD_PRO', 'SMC_GOLD_CHALLENGE',
]);
export const usesSharedExit = (strategyId?: string) => SHARED_ENTRY_STRATEGIES.has(strategyId ?? '') || (strategyId ?? '').startsWith('GOLD_SCALP');

/** Strategies whose targets come from the "Target" points; the others set their own from the chart. */
const POINT_TARGETS = new Set([
  'AI_MOMENTUM', 'EMA_CROSS', 'RSI_REVERSION', 'LIQUIDITY_SWEEP', 'SIDEWAYS_BREAKOUT', 'MSM_SCALP', 'XAUUSD_SESSION_BREAKOUT',
  'SMC_GOLD_PRO', 'SMC_GOLD_CHALLENGE',
]);
export const usesPointTargets = (strategyId?: string) => POINT_TARGETS.has(strategyId ?? '');

export type SharedExitMode = 'TP1' | 'TP2' | 'TP3' | 'TRAIL';
export const SHARED_EXIT_OPTIONS: ReadonlyArray<{ value: SharedExitMode; label: string }> = [
  { value: 'TP1', label: 'TP1 only' },
  { value: 'TP2', label: 'TP2 only' },
  { value: 'TP3', label: 'TP3 only' },
  { value: 'TRAIL', label: 'All TP (ladder)' },
];
export const sharedExitMode = (value: unknown): SharedExitMode =>
  SHARED_EXIT_OPTIONS.find((option) => option.value === value)?.value ?? 'TP1';

/** Old settings that these strategies do not read. */
export const SHARED_EXIT_UNUSED_PARAMS = ['trailSlAfterTarget'];
