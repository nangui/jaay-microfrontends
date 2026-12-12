// Host-side federation build: publishes the host's own Vue as a shared file,
// so Nuxt (built by Vite) and the remotes resolve "vue" to the same URL.
import { withNativeFederation, fromPackageJson } from '@softarc/native-federation/config';

export default withNativeFederation({
  name: 'host',
  exposes: {},
  shared: fromPackageJson().only(['vue']),
});
