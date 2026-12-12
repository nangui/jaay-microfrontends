import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'credit',
  exposes: { './CreditTile': './src/credit-tile.js' },
  shared: fromPackageJson().only(['vue']),
});
