import * as SecureStore from '@/lib/secure-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { withLegacyThemeKeys, type ThemeColors } from '@/constants/theme';

const PRESET_KEY = 'tradeai_theme_preset';
const MODE_KEY = 'tradeai_theme_mode';
const CUSTOM_ACCENT_KEY = 'tradeai_theme_custom_accent';

export type ThemePreset = 'evergreen' | 'ocean' | 'graphite';
export type ThemeMode = 'dark' | 'light' | 'system';
export type ResolvedAppearance = 'dark' | 'light';

const HEX = /^#[0-9A-Fa-f]{6}$/;

type PaletteBase = Omit<ThemeColors, 'mint' | 'mintDim' | 'red'>;

const darkBases: Record<ThemePreset, PaletteBase> = {
  evergreen: {
    bg: '#101413',
    panel: '#141a17',
    line: '#2a342e',
    text: '#e8efea',
    muted: '#8a968f',
    quiet: '#6a756f',
    accent: '#78d7ae',
    accentDim: '#1c2921',
    danger: '#e2a295',
  },
  ocean: {
    bg: '#101719',
    panel: '#162125',
    line: '#2b3a40',
    text: '#e8f0f2',
    muted: '#91a5aa',
    quiet: '#6c8288',
    accent: '#70c8d8',
    accentDim: '#1b3036',
    danger: '#e29b95',
  },
  graphite: {
    bg: '#141414',
    panel: '#1c1c1c',
    line: '#363636',
    text: '#f0f0f0',
    muted: '#a0a0a0',
    quiet: '#777777',
    accent: '#d3bd85',
    accentDim: '#302b20',
    danger: '#e29b95',
  },
};

const lightBases: Record<ThemePreset, PaletteBase> = {
  evergreen: {
    bg: '#eff3f0',
    panel: '#ffffff',
    line: '#d4ddd7',
    text: '#141a17',
    muted: '#3f4a44',
    quiet: '#56625c',
    accent: '#2d9b6e',
    accentDim: '#dff5ea',
    danger: '#c45f4f',
  },
  ocean: {
    bg: '#eef4f5',
    panel: '#ffffff',
    line: '#cddde0',
    text: '#121d20',
    muted: '#5a7178',
    quiet: '#7a9299',
    accent: '#1f8fa3',
    accentDim: '#daf2f6',
    danger: '#c45f4f',
  },
  graphite: {
    bg: '#f2f2f2',
    panel: '#ffffff',
    line: '#d8d8d8',
    text: '#1a1a1a',
    muted: '#666666',
    quiet: '#888888',
    accent: '#9a7d3c',
    accentDim: '#f5eeda',
    danger: '#c45f4f',
  },
};

function mixAccent(base: PaletteBase, accent: string, appearance: ResolvedAppearance): PaletteBase {
  const accentDim =
    appearance === 'light'
      ? `${accent}28`
      : `${accent}26`;
  return { ...base, accent, accentDim };
}

function resolveAppearance(mode: ThemeMode, systemScheme: 'light' | 'dark' | null | undefined): ResolvedAppearance {
  if (mode === 'system') {
    return systemScheme === 'light' ? 'light' : 'dark';
  }
  return mode;
}

type AppThemeContextValue = {
  preset: ThemePreset;
  mode: ThemeMode;
  appearance: ResolvedAppearance;
  customAccent: string | null;
  colors: ThemeColors;
  setPreset: (preset: ThemePreset) => Promise<void>;
  setMode: (mode: ThemeMode) => Promise<void>;
  setCustomAccent: (hex: string | null) => Promise<void>;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preset, setPresetState] = useState<ThemePreset>('evergreen');
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [customAccent, setCustomAccentState] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      SecureStore.getItemAsync(PRESET_KEY),
      SecureStore.getItemAsync(MODE_KEY),
      SecureStore.getItemAsync(CUSTOM_ACCENT_KEY),
    ])
      .then(([p, m, accent]) => {
        if (p === 'evergreen' || p === 'ocean' || p === 'graphite') setPresetState(p);
        if (m === 'dark' || m === 'light' || m === 'system') setModeState(m);
        if (accent && HEX.test(accent)) setCustomAccentState(accent);
      })
      .catch(() => undefined);
  }, []);

  const appearance = resolveAppearance(mode, systemScheme);

  const setPreset = useCallback(async (next: ThemePreset) => {
    setPresetState(next);
    try {
      await SecureStore.setItemAsync(PRESET_KEY, next);
    } catch {
      /* session-only */
    }
  }, []);

  const setMode = useCallback(async (next: ThemeMode) => {
    setModeState(next);
    try {
      await SecureStore.setItemAsync(MODE_KEY, next);
    } catch {
      /* session-only */
    }
  }, []);

  const setCustomAccent = useCallback(async (hex: string | null) => {
    const normalized = hex && HEX.test(hex) ? hex : null;
    setCustomAccentState(normalized);
    try {
      if (normalized) await SecureStore.setItemAsync(CUSTOM_ACCENT_KEY, normalized);
      else await SecureStore.deleteItemAsync(CUSTOM_ACCENT_KEY);
    } catch {
      /* session-only */
    }
  }, []);

  const colors = useMemo(() => {
    const table = appearance === 'light' ? lightBases : darkBases;
    let base = table[preset];
    if (customAccent) base = mixAccent(base, customAccent, appearance);
    return withLegacyThemeKeys(base);
  }, [appearance, preset, customAccent]);

  const value = useMemo(
    () => ({
      preset,
      mode,
      appearance,
      customAccent,
      colors,
      setPreset,
      setMode,
      setCustomAccent,
    }),
    [preset, mode, appearance, customAccent, colors, setPreset, setMode, setCustomAccent],
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error('useAppTheme must be used within AppThemeProvider');
  return context;
}