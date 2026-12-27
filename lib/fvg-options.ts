/** FVG + IFVG: which entries it takes. Breakaway starts off on gold; in India all three start on. */

export const FVG_ID = 'FVG_IFVG';
export const FVG_ENTRIES = [
  { key: 'enablePullback', label: 'Pullback entry', on: true },
  { key: 'enableBreakaway', label: 'Breakaway entry', on: false },
  { key: 'enableIfvg', label: 'IFVG entry', on: true },
] as const;
export type FvgEntryKey = (typeof FVG_ENTRIES)[number]['key'];
export type FvgInput = Record<FvgEntryKey, boolean>;
export const FVG_PARAM_KEYS: string[] = FVG_ENTRIES.map((entry) => entry.key);

/** From saved strategy parameters; missing = the default. */
export const fvgFromParams = (params: Record<string, string | number | undefined>): FvgInput =>
  Object.fromEntries(FVG_ENTRIES.map(({ key, on }) => [key, params[key] === undefined ? on : Number(params[key]) >= 1])) as FvgInput;
export const FVG_DEFAULT: FvgInput = fvgFromParams({});
/** India saves true/false; missing = on. */
export const fvgFromIndia = (row: Partial<FvgInput>): FvgInput =>
  Object.fromEntries(FVG_ENTRIES.map(({ key }) => [key, row[key] ?? true])) as FvgInput;
/** The gold engine takes numbers only. */
export const fvgToParams = (input: FvgInput): Record<string, number> =>
  Object.fromEntries(FVG_ENTRIES.map(({ key }) => [key, input[key] ? 1 : 0]));
/** The last entry that is on cannot be switched off: the strategy would never trade. */
export const fvgLocked = (input: FvgInput, key: FvgEntryKey) => input[key] && FVG_ENTRIES.filter((entry) => input[entry.key]).length === 1;
