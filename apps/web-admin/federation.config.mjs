// The back-office, loaded by the web host at runtime. Vue comes from the host (ADR 0002).
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'admin',
  exposes: { './AdminPage': './src/admin-page.ts' },
  shared: fromPackageJson().only(['vue']),
});
