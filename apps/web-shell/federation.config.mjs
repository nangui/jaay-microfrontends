// The host's own federation build: publishes the host's Vue as a shared file, so Nuxt (built by
// Vite) and the remotes resolve "vue" to the same URL and Vue loads once (ADR 0002, spike 1).
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'host',
  exposes: {},
  shared: fromPackageJson().only(['vue']),
});
