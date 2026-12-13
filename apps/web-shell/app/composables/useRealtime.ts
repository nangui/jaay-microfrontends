import { RealtimeClient } from '~/utils/realtime-client';

let client: RealtimeClient | undefined;

/** The shop's live module state over /ws, shared by the host and the remotes it mounts. */
export function useRealtime(): RealtimeClient {
  const { session, signOut } = useSession();
  const api = useApi();
  client ??= new RealtimeClient({
    url: `${useRuntimeConfig().public.apiUrl.replace(/^http/, 'ws')}/ws`,
    getToken: () => session.value?.token ?? null,
    // The API client's renewal: one refresh, even when requests expire at the same time.
    renew: () => api.renew(),
    onUnauthorized: () => {
      signOut();
      void navigateTo('/connexion');
    },
  });
  return client;
}
