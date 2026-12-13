import { createAuthService } from '~/services/auth';
import { authServiceKey } from '~/services/inject';

/** The host's services, built once on the API client and provided to every page and layout. */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.provide(authServiceKey, createAuthService(useApi()));
});
