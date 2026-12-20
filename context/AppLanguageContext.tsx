import * as SecureStore from '@/lib/secure-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import { isAppLang, type AppLang } from '@/lib/field-help';

const STORAGE_KEY = 'tradeai_app_lang';

type AppLanguageCtx = { lang: AppLang; setLang: (lang: AppLang) => void };

const AppLanguageContext = createContext<AppLanguageCtx>({ lang: 'en', setLang: () => {} });

/**
 * The app language for help text (info tips). Saved in the user's profile so web and mobile match;
 * the device copy gives the last choice at once, before the profile answers.
 */
export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [lang, setLangState] = useState<AppLang>('en');

  useEffect(() => {
    void SecureStore.getItemAsync(STORAGE_KEY)
      .then((saved) => {
        if (isAppLang(saved)) setLangState(saved);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiFetch<{ language?: string }>('/users/me/profile', { token })
      .then((profile) => {
        if (cancelled || !isAppLang(profile?.language)) return;
        setLangState(profile.language);
        void SecureStore.setItemAsync(STORAGE_KEY, profile.language).catch(() => {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token]);

  const setLang = useCallback(
    (next: AppLang) => {
      setLangState(next);
      void SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
      if (token) {
        void apiFetch('/users/me/profile', { token, method: 'PATCH', body: JSON.stringify({ language: next }) }).catch(() => {});
      }
    },
    [token],
  );

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <AppLanguageContext.Provider value={value}>{children}</AppLanguageContext.Provider>;
}

export function useAppLanguage() {
  return useContext(AppLanguageContext);
}
