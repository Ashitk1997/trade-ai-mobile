import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { nativeModuleCleanPaths } from './patch-worklets-win-path.mjs';

/** Remove stale CMake output (Gradle daemon often keeps old D:\\...\\.cxx paths). */
export function cleanNativeCmakeCaches(projectRoot) {
  const targets = [
    ...nativeModuleCleanPaths(projectRoot),
    path.join(projectRoot, 'android', 'app', '.cxx'),
    path.join(projectRoot, 'android', 'app', 'build'),
    'C:/tap-cxx/app',
  ];
  for (const dir of targets) {
    if (existsSync(dir)) {
      console.log(`[clean] Removing ${dir}`);
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

export function stopGradleDaemon(androidDir) {
  if (process.platform !== 'win32') return;
  console.log('[clean] Stopping Gradle daemon (clears stale CMake paths)…');
  spawnSync('gradlew.bat', ['--stop'], { cwd: androidDir, shell: true, stdio: 'inherit' });
}

export function maybeReinvokeFromShortPath() {
  return false;
}