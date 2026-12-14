// The session in the device's secure storage, with react-native-keychain: the iOS Keychain, and on
// Android a value encrypted with AES-GCM under a key held by the Android Keystore.
import * as Keychain from 'react-native-keychain';
import type { SecureStorage } from './session-store';

const SERVICE = { service: 'jaay.session' };

export function keychainStorage(): SecureStorage {
  return {
    async read() {
      const kept = await Keychain.getGenericPassword(SERVICE);
      return kept ? kept.password : null;
    },
    async write(value) {
      const saved = await Keychain.setGenericPassword('session', value, {
        ...SERVICE,
        // Readable in the background once the phone was unlocked after a restart (renewal, task 11);
        // never copied to another device through a backup.
        accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
      });
      if (!saved) throw new Error('the keychain refused the session');
    },
    async clear() {
      await Keychain.resetGenericPassword(SERVICE);
    },
  };
}
