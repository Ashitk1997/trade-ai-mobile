/**
 * Bump app.version.json (build = versionCode only; patch = semver patch + versionCode).
 * Usage: node scripts/bump-version.mjs [build|patch|minor|major]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { root } from './load-env.mjs';
import { readAppVersionFile, syncAppVersion } from './sync-app-version.mjs';

const versionPath = path.join(root, 'app.version.json');

function parseSemver(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) throw new Error(`Invalid semver in app.version.json: ${v}`);
  return { major: +m[1], minor: +m[2], patch: +m[3] };
}

function formatSemver({ major, minor, patch }) {
  return `${major}.${minor}.${patch}`;
}

/** @param {'build'|'patch'|'minor'|'major'} mode */
export function bumpAppVersion(mode = 'build', { quiet = false } = {}) {
  const cur = readAppVersionFile();
  let next = { ...cur };

  if (mode === 'build') {
    next.versionCode = cur.versionCode + 1;
    next.iosBuildNumber = String(next.versionCode);
  } else {
    const s = parseSemver(cur.version);
    if (mode === 'patch') s.patch += 1;
    else if (mode === 'minor') {
      s.minor += 1;
      s.patch = 0;
    } else if (mode === 'major') {
      s.major += 1;
      s.minor = 0;
      s.patch = 0;
    } else {
      throw new Error(`Unknown bump mode: ${mode}`);
    }
    next.version = formatSemver(s);
    next.versionCode = cur.versionCode + 1;
    next.iosBuildNumber = String(next.versionCode);
  }

  writeFileSync(versionPath, `${JSON.stringify(next, null, 2)}\n`);
  if (!quiet) {
    console.log(
      `[version] ${cur.version} (b${cur.versionCode}) → ${next.version} (b${next.versionCode}) [${mode}]`,
    );
  }
  syncAppVersion({ quiet: true });
  return next;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const mode = (process.argv[2] ?? 'build').toLowerCase();
  if (!['build', 'patch', 'minor', 'major'].includes(mode)) {
    console.error('Usage: node scripts/bump-version.mjs [build|patch|minor|major]');
    process.exit(1);
  }
  bumpAppVersion(mode);
}