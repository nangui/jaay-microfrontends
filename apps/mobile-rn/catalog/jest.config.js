module.exports = {
  preset: '@react-native/jest-preset',
  testPathIgnorePatterns: ['/node_modules/', '/build/'],
  // The host sources this remote imports resolve their packages from here, as in rspack.config.mjs.
  moduleDirectories: ['node_modules', '<rootDir>/node_modules'],
};
