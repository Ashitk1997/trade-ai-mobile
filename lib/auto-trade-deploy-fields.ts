/** Which Trade settings fields the live engine reads for each strategy. */

type StrategyId = string;

const NO_POINT_RISK = new Set<StrategyId>([
  'LIQUIDITY_SWEEP',
  'SIDEWAYS_BREAKOUT_V2',
  'SIDEWAYS_BREAKOUT_V3',
  'SILVER_BULLET',
  'VOLATILITY_BREAKOUT',
  'BREAKOUT_RETEST_FIB',
  'PDH_PDL_FVG_FIB',
  'PDH_PDL_BREAKOUT_FVG',
  'PDH_PDL_MID_SWEEP',
  'ICHIMOKU_CLOUD',
  'FVG_IFVG',
  'GOLD_EMA_40_75',
]);

export function deployUsesPointRisk(strategyId: StrategyId): boolean {
  return !NO_POINT_RISK.has(strategyId);
}

export function deployUsesCapitalGrowth(strategyId: StrategyId): boolean {
  return strategyId === 'XAUUSD_MRPC_SCALP';
}

export function deployUsesChallengePlan(strategyId: StrategyId): boolean {
  return strategyId === 'SMC_GOLD_CHALLENGE';
}

export function deployUsesPyramidAndTrail(strategyId: StrategyId, growthOn: boolean): boolean {
  if (growthOn) return false;
  if (strategyId === 'SMC_GOLD_CHALLENGE') return false;
  return deployUsesPointRisk(strategyId);
}

export function deployShowTelegramSection(engineRunMode: string): boolean {
  return engineRunMode === 'telegram' || engineRunMode === 'both' || engineRunMode === 'off';
}