import * as SecureStore from 'expo-secure-store';

/** Small key-value storage for the signed-in demo user. Phones: the OS keychain/keystore. */
export function getItem(key: string): string | null {
  try {
    return SecureStore.getItem(key);
  } catch {
    return null;
  }
}

export function setItem(key: string, value: string | null) {
  if (value === null) void SecureStore.deleteItemAsync(key);
  else SecureStore.setItem(key, value);
}
