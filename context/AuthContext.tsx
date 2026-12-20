import * as SecureStore from '@/lib/secure-storage';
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

/** `email` is the account's contact: its email, or its mobile number when it signed up without an email. */
export type AuthUser = { id: string; email: string; phone?: string | null; role: 'user' | 'admin' | 'super_admin' };

type AuthContextValue = {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  /** `identifier`: email or mobile number. */
  signIn: (identifier: string, password: string) => Promise<void>;
  /** New account with an email, a mobile number or both (at least one). Signs in on success. */
  register: (input: { email?: string; phone?: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** Use a token the API issued after an account change (e.g. a new email). */
  adoptToken: (accessToken: string) => Promise<void>;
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
      const result = await apiFetch<{ user: { _id?: string; id?: string; email?: string; phone?: string; role?: string } }>(
        '/auth/me',
        { token: stored },
      );
      const row = result.user;
      if (!row || !(row.id ?? row._id)) throw new Error('No user');
      setUser({
        id: String(row.id ?? row._id ?? ''),
        email: row.email || row.phone || '',
        phone: row.phone ?? null,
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

  const signIn = useCallback(async (identifier: string, password: string) => {
    const result = await apiFetch<{
      accessToken: string;
      user: AuthUser;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: identifier.trim(), password }),
    });
    await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
  }, []);

  const register = useCallback(async (input: { email?: string; phone?: string; password: string }) => {
    const email = input.email?.trim();
    const phone = input.phone?.trim();
    const result = await apiFetch<{
      accessToken: string;
      user: AuthUser;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...(email ? { email } : {}), ...(phone ? { phone } : {}), password: input.password }),
    });
    await SecureStore.setItemAsync(TOKEN_KEY, result.accessToken);
    setToken(result.accessToken);
    setUser(result.user);
  }, []);

  const adoptToken = useCallback(
    async (accessToken: string) => {
      await SecureStore.setItemAsync(TOKEN_KEY, accessToken);
      await refreshUser();
    },
    [refreshUser],
  );

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, signIn, register, signOut, refreshUser, adoptToken }),
    [user, token, loading, signIn, register, signOut, refreshUser, adoptToken],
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
    if (error.status === 401) return error.message || 'Invalid email/mobile number or password.';
    return error.message;
  }
  const msg = error instanceof Error ? error.message : '';
  if (/network request failed|failed to fetch/i.test(msg)) {
    return 'Network error — phone cannot reach the API. Use PC IP in .env (e.g. http://192.168.x.x:4000), same Wi-Fi.';
  }
  return msg || 'Login failed.';
}