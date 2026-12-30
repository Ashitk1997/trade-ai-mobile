/** Gold 40/75 EMA: the SL distance the user sets, in price points (XAUUSD: 1 point = $1.00 of price). */
export const GOLD_EMA_ID = 'GOLD_EMA_40_75';
export const GOLD_EMA_STOP_KEY = 'emergencyStopPoints';
export const GOLD_EMA_STOP_DEFAULT = '50';
export const goldEmaStopValid = (value: string) => /^\d+(\.\d+)?$/.test(value.trim()) && Number(value) >= 5 && Number(value) <= 500;
export const GOLD_EMA_STOP_ERROR = 'SL must be 5 to 500 points.';
/** What the SL costs with 0.01 lot (1 oz), and what our test showed for a close SL. */
export const goldEmaStopNote = (value: string) => (goldEmaStopValid(value)
  ? `About $${Number(value)} loss with 0.01 lot when it is hit.${Number(value) < 20 ? ' In our 2026 test an SL of 10 or 15 lost money: gold moves that far too often.' : ''}`
  : GOLD_EMA_STOP_ERROR);
