import Constants from 'expo-constants';

/** Resolved API base used for fetch/SSE (APK uses build-time extra.apiUrl). */
export function getApiBaseUrl(): string {
  const extra = Constants.expoConfig?.extra as { apiUrl?: string } | undefined;
  const fromExtra = extra?.apiUrl?.trim();
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  const isExpoGo = Constants.appOwnership === 'expo';
  const fallback = 'http://localhost:4000';
  const base = (
    isExpoGo
      ? (fromEnv ?? fromExtra ?? fallback)
      : (fromExtra ?? fromEnv ?? fallback)
  ).replace(/\/$/, '');
  return base;
}