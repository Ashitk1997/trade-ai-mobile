/**
 * Local release APK: disable R8 minify (avoids Expo/RN startup crashes from over-shrinking).
 * Play Store builds can re-enable via EAS / gradle.properties.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const props = path.join(root, 'android', 'gradle.properties');
const marker = 'tradeai-local-release-no-minify';

if (!existsSync(props)) {
  console.warn('[release-safe] gradle.properties missing — skip.');
  process.exit(0);
}

let text = readFileSync(props, 'utf8');
const minifyOff = 'android.enableMinifyInReleaseBuilds=false';
const newArchOff = 'newArchEnabled=false';

function apply() {
  let changed = false;
  if (text.includes('android.enableMinifyInReleaseBuilds=true')) {
    text = text.replace(/android\.enableMinifyInReleaseBuilds=true/g, minifyOff);
    changed = true;
  }
  if (text.includes('newArchEnabled=true')) {
    text = text.replace(/newArchEnabled=true/g, newArchOff);
    changed = true;
  }
  if (!text.includes(marker)) {
    text += `\n# ${marker}\n`;
    changed = true;
  }
  if (!text.includes(minifyOff)) {
    text += `${minifyOff}\n`;
    changed = true;
  }
  if (!text.includes(newArchOff)) {
    text += `${newArchOff}\n`;
    changed = true;
  }
  return changed;
}

if (text.includes(marker)) {
  if (apply()) {
    writeFileSync(props, text);
    console.log('[release-safe] Updated release safety flags.');
  } else {
    console.log('[release-safe] Release safety flags already set.');
  }
  process.exit(0);
}

apply();
writeFileSync(props, text);
console.log('[release-safe] Disabled R8 minify + New Arch for local release APK.');