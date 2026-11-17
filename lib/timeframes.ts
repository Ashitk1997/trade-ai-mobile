export const TIMEFRAME_OPTIONS = [
  { value: 1, label: 'M1' },
  { value: 5, label: 'M5' },
  { value: 15, label: 'M15' },
  { value: 30, label: 'M30' },
  { value: 60, label: 'H1' },
  { value: 240, label: 'H4' },
  { value: 1440, label: 'D1' },
] as const;

export function timeframeLabel(value: number): string {
  return TIMEFRAME_OPTIONS.find((t) => t.value === value)?.label ?? `TF ${value}`;
}