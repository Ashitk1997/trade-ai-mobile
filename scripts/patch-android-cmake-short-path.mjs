import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './load-env.mjs';

const src = path.join(root, 'scripts', 'cmake-short-path.gradle');
const destDir = path.join(root, 'android');
const dest = path.join(destDir, 'cmake-short-path.gradle');
const buildGradle = path.join(destDir, 'build.gradle');

export function applyCmakeShortPathPatch() {
  if (!existsSync(destDir)) return;
  copyFileSync(src, dest);
  if (!existsSync(buildGradle)) return;
  const marker = 'cmake-short-path.gradle';
  let text = readFileSync(buildGradle, 'utf8');
  if (!text.includes(marker)) {
    writeFileSync(buildGradle, `${text.trimEnd()}\napply from: "./cmake-short-path.gradle"\n`);
  }
}