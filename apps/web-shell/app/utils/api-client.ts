import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from '@jaay/contract/schema';

export interface ApiOptions {
  baseUrl: string;
  getToken: () => string | null;
  /** A signed-in request answered 401: the session is over. */
  onUnauthorized: () => void;
  fetch?: (request: Request) => Promise<Response>;
}

/** API client typed by the contract (packages/contract). */
export function createApi({ baseUrl, getToken, onUnauthorized, fetch }: ApiOptions) {
  const client = createClient<paths>({ baseUrl, fetch });
  const auth: Middleware = {
    onRequest({ request }) {
      const token = getToken();
      if (token) request.headers.set('authorization', `Bearer ${token}`);
      return request;
    },
    onResponse({ response }) {
      // Without a token, a 401 is a wrong password, not an expired session.
      if (response.status === 401 && getToken()) onUnauthorized();
      return response;
    },
  };
  client.use(auth);
  return client;
}

export type Api = ReturnType<typeof createApi>;
