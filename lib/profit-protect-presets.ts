import type { ProfitProtectSettings } from '@/lib/profit-protect-types';

export type ProfitProtectPresetId =
  | 'off'
  | 'auto_classic'
  | 'telegram_standard'
  | 'telegram_ladder'
  | 'custom';

export type ProfitProtectPreset = {
  id: ProfitProtectPresetId;
  title: string;
  hint: string;
  settings: ProfitProtectSettings;
};

export const PROFIT_PROTECT_PRESETS: ProfitProtectPreset[] = [
  {
    id: 'off',
    title: 'Off',
    hint: 'No automated profit protection.',
    settings: { enabled: false },
  },
  {
    id: 'auto_classic',
    title: 'Auto Trade',
    hint: '50% 1R · 50% retrace book · 50% partial.',
    settings: {
      enabled: true,
      minPeakMode: 'RISK_PCT',
      minRiskPct: 50,
      bookRetracePct: 50,
      bookVolumePct: 50,
      bookPct: 50,
      fullCloseRetracePct: 0,
      reEntryEnabled: false,
      targetLadderEnabled: false,
    },
  },
  {
    id: 'telegram_standard',
    title: 'Telegram std',
    hint: 'Peak 75% · re-entry · until TP.',
    settings: {
      enabled: true,
      bookPct: 75,
      bookVolumePct: 50,
      fullCloseRetracePct: 40,
      minPeakPoints: 10,
      minPeakMode: 'POINTS',
      reEntryEnabled: true,
      untilTpOnly: true,
      oppositeFilter: true,
      targetLadderEnabled: false,
    },
  },
  {
    id: 'telegram_ladder',
    title: 'TG + ladder',
    hint: 'Standard + TP1/TP2 ladder.',
    settings: {
      enabled: true,
      bookPct: 75,
      bookVolumePct: 50,
      fullCloseRetracePct: 40,
      minPeakPoints: 10,
      minPeakMode: 'POINTS',
      reEntryEnabled: true,
      untilTpOnly: true,
      oppositeFilter: true,
      targetLadderEnabled: true,
      targetLadderTp1Pct: 25,
      targetLadderTp2Pct: 25,
    },
  },
  {
    id: 'custom',
    title: 'Custom',
    hint: 'Tune every field.',
    settings: {
      enabled: true,
      bookPct: 75,
      bookVolumePct: 50,
      fullCloseRetracePct: 40,
      minPeakPoints: 10,
      minPeakMode: 'POINTS',
      minRiskPct: 50,
      reEntryEnabled: true,
      reEntrySlPoints: 10,
      maxCycles: 2,
      untilTpOnly: true,
      oppositeFilter: true,
      targetLadderEnabled: false,
    },
  },
];