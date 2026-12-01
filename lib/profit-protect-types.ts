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
  maxCycles?: number;
  untilTpOnly?: boolean;
  oppositeFilter?: boolean;
  targetLadderEnabled?: boolean;
  targetLadderTp1Pct?: number;
  targetLadderTp2Pct?: number;
};

export type ProfitProtectForm = {
  enabled: boolean;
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
    minPeakPoints: Number.isFinite(minPeak) ? Math.max(0, minPeak) : 10,
    minPeakMode: form.minPeakMode,
    minRiskPct: Number.isFinite(minRisk) ? Math.min(99, Math.max(1, minRisk)) : 50,
    reEntryEnabled: form.reEntryEnabled,
    reEntryUseLastBookVolume: form.reEntryUseLastBookVolume,
    reEntrySlPoints: Number.isFinite(reSl) ? Math.max(0.01, reSl) : 10,
    maxCycles: Number.isFinite(maxCy) ? Math.max(0, maxCy) : 2,
    untilTpOnly: form.untilTpOnly,
    oppositeFilter: form.oppositeFilter,
    targetLadderEnabled: form.targetLadderEnabled,
    targetLadderTp1Pct: Number.isFinite(ladderTp1) ? Math.min(99, Math.max(1, ladderTp1)) : 25,
    targetLadderTp2Pct: Number.isFinite(ladderTp2) ? Math.min(99, Math.max(1, ladderTp2)) : 25,
  };
}