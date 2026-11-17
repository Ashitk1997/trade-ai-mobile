export const VOLUME_LOT_PRESETS = ['0.01', '0.02', '0.03', '0.05', '0.1', '0.2', '0.5', '1', '2'] as const;

export const VOLUME_PRESET_CUSTOM = 'custom';

export function volumePresetKey(value: string): string {
  const trimmed = value.trim();
  return (VOLUME_LOT_PRESETS as readonly string[]).includes(trimmed) ? trimmed : VOLUME_PRESET_CUSTOM;
}