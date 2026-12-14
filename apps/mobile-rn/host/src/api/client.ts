// The API client typed by the contract (packages/contract/openapi.yaml, `pnpm generate:api`).
// Low level: services use it, screens never do (ADR 0011). Mirrors apps/web-shell/app/utils/api-client.ts.
import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';

export interface ApiOptions {
  baseUrl: string;
  fetch?: (request: Request) => Promise<Response>;
  /** The access token of the signed-in user, if any. */
  getToken?: () => string | null;
  /** A new access token: false when the session is over, throws when it could not tell (network, 5xx). */
  renew?: () => Promise<boolean>;
  /** A signed-in request answered 401 and the session could not be renewed: it is over. */
  onUnauthorized?: () => void;
}

const errorCode = (response: Response): Promise<unknown> =>
  response.clone().json().then((body) => body?.error?.code, () => null);

/**
 * An expired access token (401 token_expired) is renewed, then the request is sent again. Renewal
 * is shared: `renew` (the session store) runs one refresh at a time for the whole app. A renewal
 * that fails without an answer keeps the session: the request fails as it came. The `/auth/*`
 * routes are public in the contract (`security: []`) and never carry the access token.
 */
export function createApiClient({ baseUrl, fetch = (r) => globalThis.fetch(r), getToken = () => null, renew = async () => false, onUnauthorized = () => {} }: ApiOptions) {
  const client = createClient<paths>({ baseUrl, fetch });
  // A copy of each request, made before its body is read, in case it must be sent again.
  const copies = new Map<string, Request>();

  const auth: Middleware = {
    onRequest({ request, schemaPath, id }) {
      const token = getToken();
      if (token && !schemaPath.startsWith('/auth/')) request.headers.set('authorization', `Bearer ${token}`);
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
      let renewed: boolean;
      try {
        // Renewed meanwhile by another request: only send it again.
        renewed = request.headers.get('authorization') !== `Bearer ${getToken()}` || (await renew());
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
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;
