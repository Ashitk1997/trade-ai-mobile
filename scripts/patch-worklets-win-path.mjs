/**
 * Windows: short CMake staging under C:/tap-cxx for all RN native modules.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './load-env.mjs';

const STAGING_ROOT = 'C:/tap-cxx';
/** Lower value forces CMake to hash long codegen object paths (RN new architecture). */
const CMAKE_MAX = '-DCMAKE_OBJECT_PATH_MAX=48';
/** Serial ninja jobs per module — avoids clang++ LLVM OOM on Windows (worklets/reanimated). */
const CMAKE_PARALLEL_FLAG = '-DCMAKE_BUILD_PARALLEL_LEVEL=1';
const CMAKE_PARALLEL_KOTLIN = `"${CMAKE_PARALLEL_FLAG}"`;
const CMAKE_PARALLEL_GROOVY = CMAKE_PARALLEL_FLAG;

const MODULES = [
  { pkg: 'react-native-worklets', file: 'build.gradle.kts', slug: 'worklets', kotlin: true },
  { pkg: 'react-native-reanimated', file: 'build.gradle.kts', slug: 'reanimated', kotlin: true },
  { pkg: 'react-native-gesture-handler', file: 'build.gradle', slug: 'gesture-handler', kotlin: false },
  { pkg: 'react-native-screens', file: 'build.gradle', slug: 'screens', kotlin: false },
  { pkg: 'expo-modules-core', file: 'build.gradle', slug: 'expo-modules-core', kotlin: false },
];

function stagingMark(slug) {
  return `buildStagingDirectory = file("${STAGING_ROOT}/${slug}")`;
}

function stagingMarkGroovy(slug) {
  return `buildStagingDirectory file("${STAGING_ROOT}/${slug}")`;
}

function patchKotlinCmakeArgs(text) {
  let out = text.replace(/-DCMAKE_OBJECT_PATH_MAX=\d+/g, CMAKE_MAX);
  // Kotlin needs a string: repair a flag an older run wrote without quotes.
  out = out.replace(/^(\s*)-DCMAKE_OBJECT_PATH_MAX=(\d+),/gm, '$1"-DCMAKE_OBJECT_PATH_MAX=$2",');
  out = out.replace(/"-DCMAKE_BUILD_PARALLEL_LEVEL=\d+"/g, CMAKE_PARALLEL_KOTLIN);
  out = out.replace(/-DCMAKE_BUILD_PARALLEL_LEVEL=\d+,/g, `${CMAKE_PARALLEL_KOTLIN},`);
  if (!out.includes(CMAKE_PARALLEL_FLAG)) {
    if (!out.includes(CMAKE_MAX)) {
      out = out.replace(
        'arguments(\n                    "-DANDROID_STL=c++_shared",',
        `arguments(\n                    "${CMAKE_MAX}",\n                    ${CMAKE_PARALLEL_KOTLIN},\n                    "-DANDROID_STL=c++_shared",`,
      );
    }
    out = out.replace(
      /arguments\(\s*\n\s*"-DCMAKE_OBJECT_PATH_MAX=/,
      `arguments(\n                    ${CMAKE_PARALLEL_KOTLIN},\n                    "-DCMAKE_OBJECT_PATH_MAX=`,
    );
    out = out.replace(
      /arguments\(\s*\n\s*"-DANDROID_STL=c\+\+_shared",/,
      `arguments(\n                    ${CMAKE_PARALLEL_KOTLIN},\n                    "-DANDROID_STL=c++_shared",`,
    );
  }
  return out;
}

function patchKotlin(filePath, slug) {
  const mark = stagingMark(slug);
  if (!existsSync(filePath)) return false;
  let text = readFileSync(filePath, 'utf8');
  const before = text;
  text = patchKotlinCmakeArgs(text);
  const hadStaging = text.includes(mark);

  if (hadStaging) {
    if (text !== before) writeFileSync(filePath, text);
    return text !== before;
  }

  const patched = `    externalNativeBuild {
        cmake {
            path = file("CMakeLists.txt")
            if (Os.isFamily(Os.FAMILY_WINDOWS)) {
                ${mark}
            }
        }
    }`;

  const replaced = text.replace(
    /    externalNativeBuild \{\s*\n        cmake \{\s*\n            path = file\("CMakeLists\.txt"\)\s*\n(\s*if \(Os\.isFamily\(Os\.FAMILY_WINDOWS\)\) \{[\s\S]*?\n\s*\})?\s*\n        \}\s*\n    \}/,
    patched,
  );
  if (replaced === text) {
    text = text.replace(
      /externalNativeBuild \{\s*\n\s*cmake \{\s*\n\s*path = file\("CMakeLists\.txt"\)\s*\n\s*\}\s*\n\s*\}/,
      patched,
    );
  } else {
    text = replaced;
  }

  writeFileSync(filePath, text);
  return true;
}

function ensureGroovyOsImport(text) {
  if (text.includes('org.apache.tools.ant.taskdefs.condition.Os')) return text;
  const firstImport = text.match(/^import .+$/m);
  if (firstImport) {
    return text.replace(firstImport[0], `${firstImport[0]}\nimport org.apache.tools.ant.taskdefs.condition.Os`);
  }
  return `import org.apache.tools.ant.taskdefs.condition.Os\n${text}`;
}

function patchGroovyCmakeArgs(text) {
  let out = ensureGroovyOsImport(text);
  out = out.replace(/-DCMAKE_OBJECT_PATH_MAX=\d+/g, CMAKE_MAX);
  out = out.replace(/"-DCMAKE_BUILD_PARALLEL_LEVEL=\d+"/g, `"${CMAKE_PARALLEL_GROOVY}"`);
  if (!out.includes(CMAKE_PARALLEL_FLAG)) {
    out = out.replace(
      /arguments\s+"-DREACT_NATIVE_DIR=/,
      `arguments "${CMAKE_PARALLEL_GROOVY}",\n                        "-DREACT_NATIVE_DIR=`,
    );
    out = out.replace(
      /arguments\s+"-DANDROID_STL=c\+\+_shared"/,
      `arguments "${CMAKE_PARALLEL_GROOVY}",\n                        "-DANDROID_STL=c++_shared"`,
    );
  }
  if (!out.includes(CMAKE_MAX)) {
    out = out.replace(
      /arguments\s+"-DREACT_NATIVE_DIR=/,
      `arguments "${CMAKE_MAX}",\n                        "-DREACT_NATIVE_DIR=`,
    );
    out = out.replace(
      /arguments\s+"-DANDROID_STL=c\+\+_shared"/,
      `arguments "${CMAKE_MAX}",\n                        "-DANDROID_STL=c++_shared"`,
    );
    out = out.replace(
      /arguments\(\*cppArguments\)/,
      `arguments "${CMAKE_MAX}", *cppArguments`,
    );
  }
  return out;
}

function patchGroovy(filePath, slug) {
  const markGroovy = stagingMarkGroovy(slug);
  if (!existsSync(filePath)) return false;
  let text = readFileSync(filePath, 'utf8');
  const before = text;
  text = patchGroovyCmakeArgs(text);
  const hadStaging = text.includes(markGroovy);

  if (hadStaging) {
    if (text !== before) writeFileSync(filePath, text);
    return text !== before;
  }

  const winBlock = `
            if (Os.isFamily(Os.FAMILY_WINDOWS)) {
                ${markGroovy}
            }`;

  text = text.replace(
    /(    externalNativeBuild \{\s*\n        cmake \{\s*\n            path "[^"]+"\s*\n)(        \}\s*\n    \})/,
    `$1${winBlock}\n$2`,
  );
  const winBlock2 = `
      if (Os.isFamily(Os.FAMILY_WINDOWS)) {
        ${markGroovy}
      }`;
  text = text.replace(
    /(  externalNativeBuild \{\s*\n    cmake \{\s*\n      path "[^"]+"\s*\n)(    \}\s*\n  \})/,
    `$1${winBlock2}\n$2`,
  );

  writeFileSync(filePath, text);
  return true;
}

function patchModule(mod) {
  const filePath = path.join(root, 'node_modules', mod.pkg, 'android', mod.file);
  return mod.kotlin ? patchKotlin(filePath, mod.slug) : patchGroovy(filePath, mod.slug);
}

function verifyPatched() {
  let ok = true;
  for (const mod of MODULES) {
    const filePath = path.join(root, 'node_modules', mod.pkg, 'android', mod.file);
    if (!existsSync(filePath)) {
      console.warn(`[patch] skip missing ${mod.pkg}`);
      continue;
    }
    const text = readFileSync(filePath, 'utf8');
    const mark = mod.kotlin ? stagingMark(mod.slug) : stagingMarkGroovy(mod.slug);
    if (!text.includes(mark)) {
      console.error(`[patch] MISSING staging for ${mod.pkg}`);
      ok = false;
    }
    if (mod.kotlin && (!text.includes(CMAKE_MAX) || !text.includes('CMAKE_BUILD_PARALLEL_LEVEL=1'))) {
      console.error(`[patch] MISSING CMake RAM/path flags for ${mod.pkg}`);
      ok = false;
    }
  }
  if (ok) console.log(`[patch] OK: ${MODULES.length} native modules → ${STAGING_ROOT}`);
  return ok;
}

export function patchWorkletsWindowsPaths() {
  if (process.platform !== 'win32') return true;
  mkdirSync(STAGING_ROOT, { recursive: true });
  let changed = 0;
  for (const mod of MODULES) {
    if (patchModule(mod)) changed += 1;
  }
  if (changed > 0) console.log(`[patch] Updated ${changed} Android CMake module(s).`);
  return verifyPatched();
}

export function nativeModuleCleanPaths(projectRoot) {
  const dirs = [];
  for (const mod of MODULES) {
    const base = path.join(projectRoot, 'node_modules', mod.pkg, 'android');
    dirs.push(path.join(base, '.cxx'), path.join(base, 'build'));
    dirs.push(`${STAGING_ROOT}/${mod.slug}`);
  }
  return dirs;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  if (!patchWorkletsWindowsPaths()) process.exit(1);
}