import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { ExpoConfig } from 'expo/config';

const appJson = JSON.parse(
  readFileSync(path.join(__dirname, 'app.json'), 'utf8'),
) as { expo: ExpoConfig };

export default (): ExpoConfig => {
  const base = appJson.expo;
  const apiUrl = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

  return {
    ...base,
    /** `server` SSR causes noisy "Metro error: aborted" when Expo Go reloads; mobile uses native only. */
    web: {
      ...(typeof base.web === 'object' && base.web !== null ? base.web : {}),
      bundler: 'metro',
      output: 'single',
    },
    android: {
      ...base.android,
      package: base.android?.package ?? 'com.tradeai.pro',
      /** Required for http:// LAN API (not https). */
      usesCleartextTraffic: true,
    },
    extra: {
      ...(typeof base.extra === 'object' && base.extra !== null ? base.extra : {}),
      apiUrl,
    },
  };
};