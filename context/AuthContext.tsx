import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { apiFetch, ApiError } from '@/lib/api';

const TOKEN_KEY = 'tradeai_access_token';

export type AuthUser = { id: string; email: string; role: 'user' | 'admin' | 'super_admin' };

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const stored = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!stored) {
      setUser(null);
      setToken(null);
      return;
    }
    try {
      const result = await apiFetch<{ user: { _id?: string; id?: string; email: string; role?: string } }>(
        '/auth/me',
        { token: stored },
      );
      const row = result.user;
      if (!row?.email) throw new Error('No user');
      setUser({
        id: String(row.id ?? row._id ?? ''),
        email: row.email,
        role:
          row.role === 'super_admin' ? 'super_admin' : row.role === 'admin' ? 'admin' : 'user',
      });
      setToken(stored);
    } catch {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setUser(null);
      setToken(null);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        await refreshUser();
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await apiFetch<{
      accessToken: string;
      user: AuthUser;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    });
    await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
  }, []);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, signIn, signOut, refreshUser }),
    [user, token, loading, signIn, signOut, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return error.message;
    if (error.status === 401) return 'Invalid email or password.';
    return error.message;
  }
  const msg = error instanceof Error ? error.message : '';
  if (/network request failed|failed to fetch/i.test(msg)) {
    return 'Network error — phone cannot reach the API. Use PC IP in .env (e.g. http://192.168.x.x:4000), same Wi-Fi.';
  }
  return msg || 'Login failed.';
}