// The shop space, loaded by the web host at runtime. Vue comes from the host (ADR 0002).
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'modules',
  exposes: { './ModulesPage': './src/modules-page.ts' },
  shared: fromPackageJson().only(['vue']),
});
