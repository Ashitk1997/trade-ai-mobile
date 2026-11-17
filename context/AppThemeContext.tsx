import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const THEME_KEY = 'tradeai_theme_preset';

export type ThemePreset = 'evergreen' | 'ocean' | 'graphite';

const palettes = {
  evergreen: { bg: '#101413', panel: '#141a17', line: '#2a342e', text: '#e8efea', muted: '#8a968f', quiet: '#6a756f', accent: '#78d7ae', accentDim: '#1c2921', danger: '#e2a295' },
  ocean: { bg: '#101719', panel: '#162125', line: '#2b3a40', text: '#e8f0f2', muted: '#91a5aa', quiet: '#6c8288', accent: '#70c8d8', accentDim: '#1b3036', danger: '#e29b95' },
  graphite: { bg: '#141414', panel: '#1c1c1c', line: '#363636', text: '#f0f0f0', muted: '#a0a0a0', quiet: '#777777', accent: '#d3bd85', accentDim: '#302b20', danger: '#e29b95' },
} as const;

type AppThemeContextValue = {
  preset: ThemePreset;
  colors: (typeof palettes)[ThemePreset];
  setPreset: (preset: ThemePreset) => Promise<void>;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [preset, setPresetState] = useState<ThemePreset>('evergreen');

  useEffect(() => {
    void SecureStore.getItemAsync(THEME_KEY).then((value) => {
      if (value === 'evergreen' || value === 'ocean' || value === 'graphite') setPresetState(value);
    }).catch(() => undefined);
  }, []);

  const setPreset = useCallback(async (next: ThemePreset) => {
    setPresetState(next);
    try {
      await SecureStore.setItemAsync(THEME_KEY, next);
    } catch {
      // Keep the selected theme for the current app session if secure storage is unavailable.
    }
  }, []);

  const value = useMemo(() => ({ preset, colors: palettes[preset], setPreset }), [preset, setPreset]);
  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error('useAppTheme must be used within AppThemeProvider');
  return context;
}