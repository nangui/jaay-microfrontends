// The library's documented Jest mock (oblador.github.io/react-native-keychain/jest.html): the real
// module needs its native TurboModule. Jest uses it for every test, as it sits next to node_modules.
const keychain = {
  ACCESSIBLE: { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AccessibleAfterFirstUnlockThisDeviceOnly' },
  STORAGE_TYPE: { AES_GCM_NO_AUTH: 'KeystoreAESGCM_NoAuth' },
  setGenericPassword: jest.fn().mockResolvedValue({ service: 'jaay.session', storage: 'keychain' }),
  getGenericPassword: jest.fn().mockResolvedValue(false),
  hasGenericPassword: jest.fn().mockResolvedValue(false),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
};

module.exports = keychain;
