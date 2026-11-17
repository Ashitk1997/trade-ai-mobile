import path from 'node:path';
import { root } from './load-env.mjs';

/** Codegen embeds the real project path — junctions do not shorten it. */
export function warnIfProjectPathTooLongForCodegen() {
  if (process.platform !== 'win32') return;
  const resolved = path.resolve(root);
  if (resolved.length <= 28) return;
  console.warn(`
[Windows] Project path is long (${resolved.length} chars):
  ${resolved}

If APK build fails with "Filename longer than 260 characters", clone or move the app to a SHORT folder, e.g.:
  C:\\TAP\\trade-ai-mobile
Then open that folder in Cursor and run: npm run apk:release

(junction C:\\tap-build does NOT fix codegen paths.)
`);
}