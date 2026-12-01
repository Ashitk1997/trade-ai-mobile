import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { ExpoConfig } from 'expo/config';

const root = __dirname;
const googleServices = path.join(root, 'google-services.json');
const googleServicesIos = path.join(root, 'GoogleService-Info.plist');

/** Load `.env` so prebuild/Gradle always bake the same API URL as `npm run apk`. */
function loadEnvFile() {
  const envPath = path.join(root, '.env');
  if (!existsSync(envPath)) return;
  for (const raw of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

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
      permissions: ['android.permission.POST_NOTIFICATIONS', ...(base.android?.permissions ?? [])],
      ...(existsSync(googleServices) ? { googleServicesFile: './google-services.json' } : {}),
    },
    ios: {
      ...base.ios,
      ...(existsSync(googleServicesIos) ? { googleServicesFile: './GoogleService-Info.plist' } : {}),
    },
    extra: {
      ...(typeof base.extra === 'object' && base.extra !== null ? base.extra : {}),
      apiUrl,
    },
  };
};