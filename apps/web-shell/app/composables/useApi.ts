import { createApi, type Api } from '~/utils/api-client';

let api: Api | undefined;

/**
 * The typed API client. An expired access token is renewed once; a session that cannot be
 * renewed, or a refused token, ends the session and opens the sign-in page.
 */
export function useApi(): Api {
  const { session, renew, signOut } = useSession();
  const baseUrl = useRuntimeConfig().public.apiUrl;
  api ??= createApi({
    baseUrl,
    getToken: () => session.value?.token ?? null,
    renew: () => renew(baseUrl),
    onUnauthorized: () => {
      signOut();
      void navigateTo('/connexion');
    },
  });
  return api;
}
