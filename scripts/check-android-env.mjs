import { existsSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

import { loadProjectEnv, root } from './load-env.mjs';

function findAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_SDK_HOME,
    process.platform === 'win32' && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
      : null,
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
  ].filter(Boolean);

  for (const dir of candidates) {
    const sdk = path.resolve(String(dir));
    if (existsSync(path.join(sdk, 'platform-tools', 'adb.exe')) || existsSync(path.join(sdk, 'platform-tools', 'adb'))) {
      return sdk;
    }
  }
  return null;
}

function hasJava() {
  const r = spawnSync('java', ['-version'], { encoding: 'utf8', shell: process.platform === 'win32' });
  return r.status === 0 || r.stderr?.includes('version') || r.stdout?.includes('version');
}

function ensureEnvFile() {
  const envPath = path.join(root, '.env');
  const examplePath = path.join(root, '.env.example');
  if (existsSync(envPath)) {
    loadProjectEnv();
    return;
  }
  if (existsSync(examplePath)) {
    copyFileSync(examplePath, envPath);
    loadProjectEnv();
    console.log('[setup] Created .env from .env.example — edit EXPO_PUBLIC_API_URL before sharing APK.');
  } else {
    console.warn('[setup] No .env — using defaults (localhost).');
  }
}

/** @returns {boolean} */
export function ensureAndroidEnv({ quiet = false } = {}) {
  ensureEnvFile();

  if (!hasJava()) {
    console.error('\n❌ Java (JDK 17+) not found. Install Android Studio (includes JDK).\n');
    return false;
  }

  const sdk = findAndroidSdk();
  if (!sdk) {
    console.error(`
❌ Android SDK not found.

Windows fix:
  1. Install Android Studio → open once → SDK Manager → install "Android SDK"
  2. Set user env ANDROID_HOME to:
     %LOCALAPPDATA%\\Android\\Sdk
  3. Add to PATH: %ANDROID_HOME%\\platform-tools

Or re-run after Studio install — this script auto-detects the default SDK path.
`);
    return false;
  }

  if (!process.env.ANDROID_HOME) {
    process.env.ANDROID_HOME = sdk;
    process.env.ANDROID_SDK_ROOT = sdk;
    if (!quiet) console.log(`[setup] ANDROID_HOME → ${sdk}`);
  }

  const api = process.env.EXPO_PUBLIC_API_URL ?? '';
  if (!api || /localhost|127\.0\.0\.1/i.test(api)) {
    if (!quiet) {
      console.warn(
        '[setup] EXPO_PUBLIC_API_URL is localhost — OK for emulator only.\n' +
          '        For real phone APK, set PC Wi-Fi IP in .env (e.g. http://192.168.1.10:4000)\n',
      );
    }
  }

  if (!quiet) console.log('[setup] Android environment OK.\n');
  return true;
}

const entry = process.argv[1]?.replace(/\\/g, '/');
if (entry?.endsWith('check-android-env.mjs') && !process.env.TRADEAI_CHECK_ANDROID_IMPORT) {
  if (!ensureAndroidEnv()) process.exit(1);
}