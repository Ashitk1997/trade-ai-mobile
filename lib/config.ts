import Constants from 'expo-constants';

/** LAN IP for a physical device, or 10.0.2.2 for Android emulator → host machine. */
export function getApiBaseUrl(): string {
  const extra = Constants.expoConfig?.extra as { apiUrl?: string } | undefined;
  const fromExtra = extra?.apiUrl;
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  const base = (fromEnv ?? fromExtra ?? 'http://localhost:4000').replace(/\/$/, '');
  return base;
}