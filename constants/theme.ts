/** Semantic palette used across screens (resolved from mode + preset). */
export type ThemeColors = {
  bg: string;
  panel: string;
  line: string;
  text: string;
  muted: string;
  quiet: string;
  accent: string;
  accentDim: string;
  danger: string;
  /** @deprecated use accent */
  mint: string;
  /** @deprecated use accentDim */
  mintDim: string;
  /** @deprecated use danger */
  red: string;
};

export function withLegacyThemeKeys(
  c: Omit<ThemeColors, 'mint' | 'mintDim' | 'red'>,
): ThemeColors {
  return { ...c, mint: c.accent, mintDim: c.accentDim, red: c.danger };
}

/** Default dark evergreen — used only before context loads (boot). */
export const theme = withLegacyThemeKeys({
  bg: '#101413',
  panel: '#141a17',
  line: '#2a342e',
  text: '#e8efea',
  muted: '#8a968f',
  quiet: '#6a756f',
  accent: '#78d7ae',
  accentDim: '#1c2921',
  danger: '#e2a295',
});