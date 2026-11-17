/**
 * Lets assembleRelease succeed without Play Store keys — uses debug keystore (local install only).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(root, 'android', 'app');
const groovy = path.join(appDir, 'build.gradle');
const kts = path.join(appDir, 'build.gradle.kts');
const gradlePath = existsSync(kts) ? kts : groovy;

if (!existsSync(gradlePath)) {
  console.error('Run prebuild first — missing android/app/build.gradle(.kts)');
  process.exit(1);
}

const marker = 'tradeai-local-release-signing';
let text = readFileSync(gradlePath, 'utf8');
if (text.includes(marker)) {
  console.log('Release signing patch already applied.');
  process.exit(0);
}

if (gradlePath.endsWith('.kts')) {
  if (!text.includes('signingConfig = signingConfigs.getByName("debug")')) {
    text = text.replace(
      /release\s*\{/,
      `release {\n            signingConfig = signingConfigs.getByName("debug") // ${marker}`,
    );
  }
} else {
  const block = `
// ${marker}
android.buildTypes.release {
    signingConfig signingConfigs.debug
}
`;
  if (!text.includes('signingConfig signingConfigs.debug')) {
    if (!text.includes('android.buildTypes.release')) {
      text += `\n${block}\n`;
    } else {
      text = text.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{)/,
        `$1\n            signingConfig signingConfigs.debug\n            // ${marker}`,
      );
    }
  }
}

writeFileSync(gradlePath, text);
console.log('Applied local release signing (debug keystore).');