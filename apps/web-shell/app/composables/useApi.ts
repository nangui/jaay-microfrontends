import { createApi, type Api } from '~/utils/api-client';

let api: Api | undefined;

/** The typed API client; a signed-in request answered 401 ends the session and opens the sign-in page. */
export function useApi(): Api {
  const { session, signOut } = useSession();
  api ??= createApi({
    baseUrl: useRuntimeConfig().public.apiUrl,
    getToken: () => session.value?.token ?? null,
    onUnauthorized: () => {
      signOut();
      void navigateTo('/connexion');
    },
  });
  return api;
}
