import * as SecureStore from "expo-secure-store";

/**
 * The refresh token, in the phone's secure storage (the iPhone's Keychain, Android's Keystore).
 * Readable only while the phone is unlocked, and never copied to a backup or another phone.
 * The access token is never stored: it lives in memory for its 15 minutes.
 */
const KEY = "refresh_token";
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const refreshStore = {
  get: () => SecureStore.getItemAsync(KEY, OPTIONS),
  set: (token: string) => SecureStore.setItemAsync(KEY, token, OPTIONS),
  clear: () => SecureStore.deleteItemAsync(KEY, OPTIONS),
};
