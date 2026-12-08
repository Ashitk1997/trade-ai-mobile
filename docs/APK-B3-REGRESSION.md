# b3 works — b4+ instant close (regression notes)

## What b3 had (stable)
- `main`: `expo-router/entry`
- `import 'react-native-reanimated'` first in `app/_layout.tsx`
- Voice: **expo-speech** only (no `playPushVoiceUrl` / no `expo-av` in JS bundle)
- Release: **no R8 minify** (default prebuild)
- Bell count: local polling in `NotificationsBell` (no global context)

## What broke later builds
| Build | Likely break |
|-------|----------------|
| **b4+** | JS wired **Edge MP3** → `expo-av` (`playPushVoiceUrl`) at startup import chain |
| **b6+** | `android.enableMinifyInReleaseBuilds=true` → R8 stripped `expo-av` / Expo Kotlin → native crash on open |
| **b7** | `expo-keep-awake` missing while `expo-av` references `KeepAwakeManager` under R8 |
| **b8** | Custom `index.js` entry + still shipping `expo-av` native |

## Current policy (b9+)
- Mobile voice: **expo-speech** + API `ttsText` (same UX as b3; web still plays MP3).
- Optional MP3: set `EXPO_PUBLIC_VOICE_MP3=1` and rebuild the native app. Playback uses SDK-compatible `expo-audio` and falls back to device speech if it cannot start. Test on a device before enabling it in production.
- Local release: `patch-android-release-safe.mjs` forces **minify off** + documents New Arch.