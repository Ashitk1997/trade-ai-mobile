import Constants from 'expo-constants';

/** Shown in UI; mirrors app.version.json after sync + prebuild. */
export function getAppVersionLabel(): string {
  const v = Constants.expoConfig?.version ?? '0.0.0';
  const code =
    Constants.expoConfig?.android?.versionCode ??
    Constants.nativeBuildVersion ??
    undefined;
  return code != null ? `v${v} (${code})` : `v${v}`;
}

export function getAppVersionParts(): { version: string; versionCode?: number } {
  return {
    version: Constants.expoConfig?.version ?? '0.0.0',
    versionCode: Constants.expoConfig?.android?.versionCode,
  };
}