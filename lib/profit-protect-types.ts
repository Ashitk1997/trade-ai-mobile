/** Early exit before the SL + re-entry (API: auto-trade/loss-guard.util.ts). Independent of `enabled`. */
export type LossGuardBufferMode = 'usd' | 'pips';
export type LossGuardSettings = {
  enabled: boolean;
  /** 'usd': bufferUsdPer001 dollars per 0.01 lot (0.02 lot = twice). 'pips': bufferPips. */
  bufferMode?: LossGuardBufferMode;
  bufferPips?: number;
  bufferUsdPer001?: number;
  reEntryDelaySec?: number;
  /** Re-enter early (before price is back past the exit) when the owner's Fusion score agrees. */
  aiReentry?: boolean;
  aiReentrySlPoints?: number;
  aiReentryMinScore?: number;
};
export type LossGuardForm = {
  enabled: boolean;
  bufferMode: LossGuardBufferMode;
  bufferPips: string;
  bufferUsd: string;
  reEntryDelaySec: string;
  aiReentry: boolean;
  aiSlPoints: string;
  aiMinScore: string;
};
export const EMPTY_LOSS_GUARD_FORM: LossGuardForm = {
  enabled: false,
  bufferMode: 'usd',
  bufferPips: '30',
  bufferUsd: '1',
  reEntryDelaySec: '10',
  aiReentry: false,
  aiSlPoints: '5',
  aiMinScore: '5',
};

export function lossGuardToForm(raw?: LossGuardSettings | null): LossGuardForm {
  if (!raw) return { ...EMPTY_LOSS_GUARD_FORM };
  // Settings saved before the dollar mode have no mode: they were pips.
  const mode: LossGuardBufferMode = raw.bufferMode ?? (raw.enabled && raw.bufferPips != null ? 'pips' : 'usd');
  return {
    enabled: Boolean(raw.enabled),
    bufferMode: mode,
    bufferPips: String(raw.bufferPips ?? 30),
    bufferUsd: String(raw.bufferUsdPer001 ?? 1),
    reEntryDelaySec: String(raw.reEntryDelaySec ?? 10),
    aiReentry: Boolean(raw.aiReentry),
    aiSlPoints: String(raw.aiReentrySlPoints ?? 5),
    aiMinScore: String(raw.aiReentryMinScore ?? 5),
  };
}

export function lossGuardFromForm(form: LossGuardForm): LossGuardSettings {
  const pips = Number.parseFloat(form.bufferPips);
  const usd = Number.parseFloat(form.bufferUsd);
  const delay = Number.parseInt(form.reEntryDelaySec, 10);
  const aiSl = Number.parseFloat(form.aiSlPoints);
  const aiScore = Number.parseFloat(form.aiMinScore);
  return {
    enabled: form.enabled,
    bufferMode: form.bufferMode,
    bufferPips: Number.isFinite(pips) ? Math.min(100000, Math.max(1, pips)) : 30,
    bufferUsdPer001: Number.isFinite(usd) && usd > 0 ? Math.min(100000, Math.max(0.01, Math.round(usd * 100) / 100)) : 1,
    reEntryDelaySec: Number.isFinite(delay) ? Math.min(600, Math.max(3, delay)) : 10,
    aiReentry: form.aiReentry,
    aiReentrySlPoints: Number.isFinite(aiSl) && aiSl > 0 ? Math.min(5000, Math.max(0.1, aiSl)) : 5,
    aiReentryMinScore: Number.isFinite(aiScore) ? Math.min(10, Math.max(1, aiScore)) : 5,
  };
}

/** "0.01 = $1 · 0.02 = $2 · 0.05 = $5" for the dollar mode hint. */
export function lossGuardUsdExamples(usdPer001: string): string {
  const v = Number.parseFloat(usdPer001);
  if (!Number.isFinite(v) || v <= 0) return '';
  return [0.01, 0.02, 0.05, 0.1].map((lot) => `${lot} lot = $${Number((v * lot * 100).toFixed(2))}`).join(' · ');
}

/** Re-entry SL per symbol (API: auto-trade/reentry-sl-by-symbol.util.ts). */
export type ReentrySlRow = { symbol: string; points: number };
export type ReentrySlFormRow = { symbol: string; points: string };

export function reentrySlToForm(rows?: ReentrySlRow[] | null): ReentrySlFormRow[] {
  return (rows ?? []).map((r) => ({ symbol: r.symbol, points: String(r.points) }));
}

function validReentrySlRow(row: ReentrySlFormRow): boolean {
  const points = Number(row.points);
  return /[A-Za-z0-9]/.test(row.symbol) && Number.isFinite(points) && points >= 0.00001;
}

export function reentrySlFromForm(rows: ReentrySlFormRow[]): ReentrySlRow[] {
  return rows
    .filter(validReentrySlRow)
    .map((r) => ({ symbol: r.symbol.trim().slice(0, 32), points: Math.min(100000, Number(r.points)) }));
}

export function incompleteReentrySlRows(rows: ReentrySlFormRow[]): boolean {
  return rows.some((r) => !validReentrySlRow(r));
}

export type ProfitProtectSettings = {
  enabled?: boolean;
  bookPct?: number;
  bookRetracePct?: number;
  bookVolumePct?: number;
  fullCloseRetracePct?: number;
  minPeakPoints?: number;
  minPeakMode?: 'POINTS' | 'RISK_PCT';
  minRiskPct?: number;
  reEntryEnabled?: boolean;
  reEntryUseLastBookVolume?: boolean;
  reEntrySlPoints?: number;
  reEntrySlBySymbol?: ReentrySlRow[];
  maxCycles?: number;
  untilTpOnly?: boolean;
  oppositeFilter?: boolean;
  targetLadderEnabled?: boolean;
  targetLadderTp1Pct?: number;
  targetLadderTp2Pct?: number;
  lossGuard?: LossGuardSettings;
};

export type ProfitProtectForm = {
  enabled: boolean;
  lossGuard?: LossGuardForm;
  bookPct: string;
  bookRetracePct: string;
  bookVolumePct: string;
  fullCloseRetracePct: string;
  minPeakPoints: string;
  minPeakMode: 'POINTS' | 'RISK_PCT';
  minRiskPct: string;
  reEntryEnabled: boolean;
  reEntryUseLastBookVolume: boolean;
  reEntrySlPoints: string;
  /** undefined = not loaded; the API then keeps the stored list. */
  reEntrySlBySymbol?: ReentrySlFormRow[];
  maxCycles: string;
  untilTpOnly: boolean;
  oppositeFilter: boolean;
  targetLadderEnabled: boolean;
  targetLadderTp1Pct: string;
  targetLadderTp2Pct: string;
};

export const EMPTY_PROFIT_PROTECT_FORM: ProfitProtectForm = {
  enabled: false,
  bookPct: '75',
  bookRetracePct: '',
  bookVolumePct: '50',
  fullCloseRetracePct: '40',
  minPeakPoints: '10',
  minPeakMode: 'POINTS',
  minRiskPct: '50',
  reEntryEnabled: true,
  reEntryUseLastBookVolume: true,
  reEntrySlPoints: '10',
  maxCycles: '2',
  untilTpOnly: true,
  oppositeFilter: true,
  targetLadderEnabled: false,
  targetLadderTp1Pct: '25',
  targetLadderTp2Pct: '25',
};

export function settingsToForm(raw: ProfitProtectSettings): ProfitProtectForm {
  return {
    enabled: Boolean(raw.enabled),
    bookPct: String(raw.bookPct ?? 75),
    bookRetracePct: raw.bookRetracePct ? String(raw.bookRetracePct) : '',
    bookVolumePct: String(raw.bookVolumePct ?? 50),
    fullCloseRetracePct: String(raw.fullCloseRetracePct ?? 40),
    minPeakPoints: String(raw.minPeakPoints ?? 10),
    minPeakMode: raw.minPeakMode === 'RISK_PCT' ? 'RISK_PCT' : 'POINTS',
    minRiskPct: String(raw.minRiskPct ?? 50),
    reEntryEnabled: raw.reEntryEnabled !== false,
    reEntryUseLastBookVolume: raw.reEntryUseLastBookVolume !== false,
    reEntrySlPoints: String(raw.reEntrySlPoints ?? 10),
    maxCycles: String(raw.maxCycles ?? 2),
    untilTpOnly: raw.untilTpOnly !== false,
    oppositeFilter: raw.oppositeFilter !== false,
    targetLadderEnabled: Boolean(raw.targetLadderEnabled),
    targetLadderTp1Pct: String(raw.targetLadderTp1Pct ?? 25),
    targetLadderTp2Pct: String(raw.targetLadderTp2Pct ?? 25),
    lossGuard: lossGuardToForm(raw.lossGuard),
    ...(raw.reEntrySlBySymbol ? { reEntrySlBySymbol: reentrySlToForm(raw.reEntrySlBySymbol) } : {}),
  };
}

export function formToPayload(form: ProfitProtectForm): ProfitProtectSettings {
  const bookPct = Number.parseInt(form.bookPct, 10);
  const bookRetraceRaw = Number.parseInt(form.bookRetracePct, 10);
  const bookVolumePct = Number.parseInt(form.bookVolumePct, 10);
  const fullCloseRetrace = Number.parseInt(form.fullCloseRetracePct, 10);
  const minPeak = Number.parseFloat(form.minPeakPoints);
  const minRisk = Number.parseInt(form.minRiskPct, 10);
  const reSl = Number.parseFloat(form.reEntrySlPoints);
  const maxCy = Number.parseInt(form.maxCycles, 10);
  const ladderTp1 = Number.parseInt(form.targetLadderTp1Pct, 10);
  const ladderTp2 = Number.parseInt(form.targetLadderTp2Pct, 10);
  return {
    enabled: form.enabled,
    bookPct: Number.isFinite(bookPct) ? Math.min(99, Math.max(50, bookPct)) : 75,
    ...(Number.isFinite(bookRetraceRaw) && bookRetraceRaw > 0
      ? { bookRetracePct: Math.min(99, Math.max(1, bookRetraceRaw)) }
      : {}),
    bookVolumePct: Number.isFinite(bookVolumePct) ? Math.min(100, Math.max(1, bookVolumePct)) : 50,
    fullCloseRetracePct: Number.isFinite(fullCloseRetrace) ? Math.min(99, Math.max(0, fullCloseRetrace)) : 40,
    minPeakPoints: Number.isFinite(minPeak) ? Math.min(5000, Math.max(0, minPeak)) : 10,
    minPeakMode: form.minPeakMode,
    minRiskPct: Number.isFinite(minRisk) ? Math.min(99, Math.max(1, minRisk)) : 50,
    reEntryEnabled: form.reEntryEnabled,
    reEntryUseLastBookVolume: form.reEntryUseLastBookVolume,
    reEntrySlPoints: Number.isFinite(reSl) ? Math.min(500, Math.max(0.01, reSl)) : 10,
    maxCycles: Number.isFinite(maxCy) ? Math.min(50, Math.max(0, maxCy)) : 2,
    untilTpOnly: form.untilTpOnly,
    oppositeFilter: form.oppositeFilter,
    targetLadderEnabled: form.targetLadderEnabled,
    targetLadderTp1Pct: Number.isFinite(ladderTp1) ? Math.min(99, Math.max(1, ladderTp1)) : 25,
    targetLadderTp2Pct: Number.isFinite(ladderTp2) ? Math.min(99, Math.max(1, ladderTp2)) : 25,
    ...(form.lossGuard ? { lossGuard: lossGuardFromForm(form.lossGuard) } : {}),
    ...(form.reEntrySlBySymbol ? { reEntrySlBySymbol: reentrySlFromForm(form.reEntrySlBySymbol) } : {}),
  };
}