import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from '@jaay/contract/schema';

export interface ApiOptions {
  baseUrl: string;
  getToken: () => string | null;
  /** Trades the refresh token for a new access token; false when the session is over, throws when it could not tell. */
  renew: () => Promise<boolean>;
  /** A signed-in request answered 401 and the session could not be renewed: it is over. */
  onUnauthorized: () => void;
  fetch?: (request: Request) => Promise<Response>;
}

const errorCode = (response: Response): Promise<unknown> =>
  response.clone().json().then((body) => body?.error?.code, () => null);

/**
 * API client typed by the contract (packages/contract). An expired access token (401
 * token_expired) is renewed once, by a single refresh shared by every request waiting on it,
 * and the request is sent again. A renewal that fails without an answer (network, 5xx) keeps the
 * session: the request fails as it came.
 */
export function createApi({ baseUrl, getToken, renew, onUnauthorized, fetch = (r) => globalThis.fetch(r) }: ApiOptions) {
  const client = createClient<paths>({ baseUrl, fetch });
  let renewing: Promise<boolean> | null = null;
  const renewOnce = () => (renewing ??= renew().finally(() => (renewing = null)));
  // A copy of each request, made before its body is read, in case it must be sent again.
  const copies = new Map<string, Request>();

  const auth: Middleware = {
    onRequest({ request, id }) {
      const token = getToken();
      if (token) request.headers.set('authorization', `Bearer ${token}`);
      copies.set(id, request.clone());
      return request;
    },
    async onResponse({ request, response, id }) {
      const copy = copies.get(id);
      copies.delete(id);
      // Without a token, a 401 is a wrong password, not an expired session.
      if (response.status !== 401 || !request.headers.has('authorization')) return response;
      if (!copy || (await errorCode(response)) !== 'token_expired') {
        onUnauthorized();
        return response;
      }
      // Renewed meanwhile by another request: only send it again.
      let renewed: boolean;
      try {
        renewed = request.headers.get('authorization') !== `Bearer ${getToken()}` || (await renewOnce());
      } catch {
        return response;
      }
      if (!renewed) {
        onUnauthorized();
        return response;
      }
      copy.headers.set('authorization', `Bearer ${getToken()}`);
      const retried = await fetch(copy);
      if (retried.status === 401) onUnauthorized();
      return retried;
    },
    onError({ id }) {
      copies.delete(id);
    },
  };
  client.use(auth);
  return Object.assign(client, { renew: renewOnce });
}

export type Api = ReturnType<typeof createApi>;
