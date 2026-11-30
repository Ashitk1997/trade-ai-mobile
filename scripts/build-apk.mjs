/**
 * Unlimited local APK builds (no Expo EAS quota).
 * Requires: JDK 17+, Android SDK (Android Studio), ANDROID_HOME set.
 */
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { loadProjectEnv, root } from './load-env.mjs';
import { ensureAndroidEnv } from './check-android-env.mjs';
import { warnIfProjectPathTooLongForCodegen } from './warn-short-project-path.mjs';
import { patchAndroidAppCmake } from './patch-android-app-cmake.mjs';
import { applyCmakeShortPathPatch } from './patch-android-cmake-short-path.mjs';
import { patchWorkletsWindowsPaths } from './patch-worklets-win-path.mjs';
import { cleanNativeCmakeCaches, stopGradleDaemon } from './win-short-path.mjs';

process.env.TRADEAI_CHECK_ANDROID_IMPORT = '1';
loadProjectEnv();

if (!ensureAndroidEnv({ quiet: true })) {
  process.exit(1);
}

function readAppVersion() {
  const appJson = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'));
  const version = appJson.expo?.version ?? '0.0.0';
  const versionCode = appJson.expo?.android?.versionCode ?? 1;
  return { version, versionCode };
}

const variant = (process.argv[2] ?? 'debug').toLowerCase();
if (variant !== 'debug' && variant !== 'release') {
  console.error('Usage: node scripts/build-apk.mjs [debug|release]');
  process.exit(1);
}

function run(cmd, args, cwd = root) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const { version, versionCode } = readAppVersion();
console.log(
  `\n[trade-ai-mobile] v${version} (build ${versionCode}) · ${variant} APK\n` +
    `API URL: ${process.env.EXPO_PUBLIC_API_URL ?? '(default localhost:4000)'}\n`,
);
warnIfProjectPathTooLongForCodegen();

console.log('[0/4] Trade Nexus icon & splash assets…');
run('node', [path.join(root, 'scripts', 'generate-brand-assets.mjs')]);

const androidDir = path.join(root, 'android');
if (!existsSync(androidDir)) {
  console.log('[1/4] expo prebuild (android)…');
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install']);
} else {
  console.log('[1/4] Sync icon/splash into existing android/…');
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install']);
}

if (variant === 'release') {
  run('node', [path.join(root, 'scripts', 'patch-android-local-release.mjs')]);
  run('node', [path.join(root, 'scripts', 'patch-android-release-safe.mjs')]);
  run('node', [path.join(root, 'scripts', 'patch-android-proguard.mjs')]);
}

applyCmakeShortPathPatch();
if (process.platform === 'win32' && !patchWorkletsWindowsPaths()) {
  process.exit(1);
}
if (process.platform === 'win32' && !patchAndroidAppCmake()) {
  process.exit(1);
}

console.log(`[2/3] Gradle assemble${variant === 'release' ? 'Release' : 'Debug'}…`);
if (process.platform === 'win32') {
  console.log('[2/3] Windows: stop Gradle daemon + wipe native CMake caches…');
  if (existsSync(androidDir)) stopGradleDaemon(androidDir);
  cleanNativeCmakeCaches(root);
}

const gradle = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const task = variant === 'release' ? 'assembleRelease' : 'assembleDebug';
const gradleArgs = [
  task,
  '-PreactNativeArchitectures=arm64-v8a',
  '--no-configuration-cache',
  '-Dorg.gradle.configuration-cache=false',
];
run(gradle, gradleArgs, androidDir);

const apkRel =
  variant === 'release'
    ? 'app/build/outputs/apk/release/app-release.apk'
    : 'app/build/outputs/apk/debug/app-debug.apk';
const apkSrc = path.join(androidDir, apkRel);
if (!existsSync(apkSrc)) {
  console.error('APK not found at', apkSrc);
  process.exit(1);
}

const outDir = path.join(root, 'dist');
mkdirSync(outDir, { recursive: true });
const apkName = `TradeAI-Pro-v${version}-b${versionCode}-${variant}.apk`;
const apkDest = path.join(outDir, apkName);
copyFileSync(apkSrc, apkDest);

if (variant === 'debug') {
  console.log(
    '\n[note] DEBUG APK needs Metro on your PC (expo start --dev-client + same Wi‑Fi or adb reverse tcp:8081 tcp:8081).\n' +
      '       For install-and-open without Metro, run: npm run apk:release\n',
  );
}

const manifest = {
  version,
  versionCode,
  variant,
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? null,
  builtAt: new Date().toISOString(),
  fileName: apkName,
  relativePath: `dist/${apkName}`,
};
writeFileSync(path.join(outDir, 'latest-build.json'), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(`[3/3] Done:\n  ${apkDest}\n  dist/latest-build.json\n`);