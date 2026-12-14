import * as Keychain from 'react-native-keychain';
import { keychainStorage } from '../keychain-storage';

const SERVICE = { service: 'jaay.session' };

test('keeps the session in the keychain, on this device only, AES-GCM in the Android Keystore', async () => {
  await keychainStorage().write('{"token":"t"}');
  expect(Keychain.setGenericPassword).toHaveBeenCalledWith('session', '{"token":"t"}', {
    ...SERVICE,
    accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
  });
});

test('reads it back, or null when nothing is kept', async () => {
  jest.mocked(Keychain.getGenericPassword).mockResolvedValueOnce({ username: 'session', password: '{"token":"t"}', service: 'jaay.session', storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH });
  expect(await keychainStorage().read()).toBe('{"token":"t"}');
  expect(await keychainStorage().read()).toBeNull();
  expect(Keychain.getGenericPassword).toHaveBeenCalledWith(SERVICE);
});

test('a write the keychain refuses is an error, not a silent loss', async () => {
  jest.mocked(Keychain.setGenericPassword).mockResolvedValueOnce(false);
  await expect(keychainStorage().write('x')).rejects.toThrow();
});

test('clears it', async () => {
  await keychainStorage().clear();
  expect(Keychain.resetGenericPassword).toHaveBeenCalledWith(SERVICE);
});
