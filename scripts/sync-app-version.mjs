/**
 * Single source of truth: app.version.json → app.json + package.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { root } from './load-env.mjs';

const versionPath = path.join(root, 'app.version.json');
const appJsonPath = path.join(root, 'app.json');
const pkgPath = path.join(root, 'package.json');

export function readAppVersionFile() {
  const raw = JSON.parse(readFileSync(versionPath, 'utf8'));
  const version = String(raw.version ?? '0.0.0');
  const versionCode = Math.max(1, Math.floor(Number(raw.versionCode) || 1));
  const iosBuildNumber = String(raw.iosBuildNumber ?? versionCode);
  return { version, versionCode, iosBuildNumber };
}

export function syncAppVersion({ quiet = false } = {}) {
  const { version, versionCode, iosBuildNumber } = readAppVersionFile();

  const appJson = JSON.parse(readFileSync(appJsonPath, 'utf8'));
  appJson.expo = appJson.expo ?? {};
  appJson.expo.version = version;
  appJson.expo.android = appJson.expo.android ?? {};
  appJson.expo.android.versionCode = versionCode;
  appJson.expo.ios = appJson.expo.ios ?? {};
  appJson.expo.ios.buildNumber = iosBuildNumber;
  writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.version = version;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  if (!quiet) {
    console.log(`[version] synced → v${version} · Android versionCode ${versionCode} · iOS build ${iosBuildNumber}`);
  }
  return { version, versionCode, iosBuildNumber };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) syncAppVersion();