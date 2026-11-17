/**
 * Patches android/app after prebuild — app module codegen CMake hits MAX_PATH on Windows.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './load-env.mjs';

const MARK = 'tradeai-win-app-cmake';
const APP_MARK = 'buildStagingDirectory file("C:/tap-cxx/app")';
const CMAKE_MAX = '-DCMAKE_OBJECT_PATH_MAX=48';

export function patchAndroidAppCmake() {
  if (process.platform !== 'win32') return true;
  const gradle = path.join(root, 'android', 'app', 'build.gradle');
  if (!existsSync(gradle)) return true;

  let text = readFileSync(gradle, 'utf8');
  if (text.includes(APP_MARK) && text.includes(CMAKE_MAX)) return true;

  text = text.replace(/-DCMAKE_OBJECT_PATH_MAX=\d+/g, CMAKE_MAX);
  if (!text.includes(CMAKE_MAX)) {
    text = text.replace(
      /(buildConfigField "String", "REACT_NATIVE_RELEASE_LEVEL"[^\n]+\n)(\s+)(\})/,
      `$1$2    externalNativeBuild {
$2        cmake {
$2            arguments "${CMAKE_MAX}" // ${MARK}
$2        }
$2    }
$2$3`,
    );
  }

  const stagingBlock = `
    // ${MARK}
    externalNativeBuild {
        cmake {
            ${APP_MARK}
        }
    }
`;

  if (!text.includes(APP_MARK)) {
    text = text.replace(
      /(\s+androidResources \{[\s\S]*?\n    \}\n)(})/,
      `$1${stagingBlock}$2`,
    );
  }

  if (!text.includes(APP_MARK)) {
    console.error('[patch] Could not patch android/app/build.gradle for C:/tap-cxx/app');
    return false;
  }

  text = text.replace(
    /if \(Os\.isFamily\(Os\.FAMILY_WINDOWS\)\) \{\s*buildStagingDirectory file\("C:\/\/tap-cxx\/app"\)\s*\}/g,
    APP_MARK,
  );

  writeFileSync(gradle, text);
  console.log('[patch] android/app → C:/tap-cxx/app (codegen CMake).');
  return true;
}