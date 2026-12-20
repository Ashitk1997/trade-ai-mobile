import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Key-value storage for the app: the phone's secure store on iOS/Android.
 * expo-secure-store has no web version, so the browser keeps values in localStorage.
 */
const web = Platform.OS === 'web';

function browserStore(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export async function getItemAsync(key: string): Promise<string | null> {
  if (web) return browserStore()?.getItem(key) ?? null;
  return SecureStore.getItemAsync(key);
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  if (web) {
    browserStore()?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  if (web) {
    browserStore()?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
