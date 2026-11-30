/**
 * Re-apply expo-av R8 rules after expo prebuild (proguard-rules.pro may be regenerated).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const proguard = path.join(root, 'android', 'app', 'proguard-rules.pro');
const marker = 'tradeai-expo-av-r8';

const block = `
# ${marker}
-dontwarn expo.modules.core.interfaces.services.KeepAwakeManager
-dontwarn expo.modules.kotlin.types.AnyTypeProvider
-dontwarn expo.modules.kotlin.types.LazyKType
-keep class expo.modules.** { *; }
-keep class io.github.expo.modules.v2.** { *; }
-keep class io.github.expo.kolibri.** { *; }
-keep @expo.modules.core.interfaces.DoNotStrip class *
-keepclassmembers class * {
  @expo.modules.core.interfaces.DoNotStrip *;
}
`;

if (!existsSync(proguard)) {
  console.warn('[proguard] android/app/proguard-rules.pro missing — run prebuild first.');
  process.exit(0);
}

let text = readFileSync(proguard, 'utf8');
if (text.includes(marker)) {
  console.log('[proguard] expo-av R8 rules already present.');
  process.exit(0);
}

writeFileSync(proguard, `${text.trimEnd()}\n${block}\n`);
console.log('[proguard] Applied expo-av R8 keep/dontwarn rules.');