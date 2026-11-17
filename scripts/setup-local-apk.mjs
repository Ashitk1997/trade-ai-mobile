/**
 * One-time helper: .env + SDK check + optional prebuild.
 * Run: npm run setup:apk
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { root } from './load-env.mjs';
import { ensureAndroidEnv } from './check-android-env.mjs';

console.log('TradeAI Pro — local APK setup\n');

if (!ensureAndroidEnv()) process.exit(1);

if (!existsSync(path.join(root, 'node_modules'))) {
  console.log('Installing npm packages…');
  const r = spawnSync('npm', ['install'], { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(1);
}

const androidDir = path.join(root, 'android');
if (!existsSync(androidDir)) {
  console.log('Running expo prebuild (android) — one-time, ~1–2 min…');
  const r = spawnSync('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  });
  if (r.status !== 0) process.exit(1);
}

console.log(`
Setup complete.

Daily APK:
  • Double-click: apk-local.bat
  • Or: npm run apk

Edit .env → EXPO_PUBLIC_API_URL=http://YOUR_PC_IP:4000 before building for your phone.
`);