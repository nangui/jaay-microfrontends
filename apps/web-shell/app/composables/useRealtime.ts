import { RealtimeClient } from '~/utils/realtime-client';

let client: RealtimeClient | undefined;

/** The shop's live module state over /ws, shared by the host and the remotes it mounts. */
export function useRealtime(): RealtimeClient {
  const { session } = useSession();
  client ??= new RealtimeClient({
    url: `${useRuntimeConfig().public.apiUrl.replace(/^http/, 'ws')}/ws`,
    getToken: () => session.value?.token ?? null,
  });
  return client;
}
