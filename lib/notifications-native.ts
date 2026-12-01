import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo-modules-core';

/** False in Expo Go (and when expo-application is missing) — avoids startup crash. */
export function notificationsNativeAvailable(): boolean {
  if (Constants.appOwnership === 'expo') return false;
  return Boolean(requireOptionalNativeModule('ExpoApplication'));
}