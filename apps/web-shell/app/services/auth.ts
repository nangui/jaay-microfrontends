// Sign-in, sign-up and sign-out on the API. No Vue here: views get this through useAuthService().
// Renewing an access token stays in the API client (utils/api-client.ts, utils/stored-session.ts).
import { call, type Result } from '@jaay/web-kit/result.js';
import type { components } from '@jaay/contract/schema';
import type { Api } from '../utils/api-client';

type Session = components['schemas']['Session'];

export interface AuthService {
  /** The new session; `bad_credentials`, or `too_many_attempts` while the API holds sign-ins back. */
  signIn(credentials: { login: string; password: string }): Promise<Result<Session>>;
  /** The new shop's session; `login_taken`, `invalid`, or `too_many_attempts` from this network. */
  signUp(account: { shopName: string; login: string; password: string }): Promise<Result<Session>>;
  /** Revokes the refresh token on the API. */
  logout(refreshToken: string): Promise<Result<void>>;
}

export function createAuthService(api: Api): AuthService {
  return {
    signIn: (credentials) => call(() => api.POST('/auth/login', { body: credentials })),
    signUp: (account) => call(() => api.POST('/auth/signup', { body: account })),
    // 204 has no body, so openapi-fetch gives no data: success is read from the status.
    logout: (refreshToken) =>
      call(async () => {
        const { response, error } = await api.POST('/auth/logout', { body: { refreshToken } });
        return response.ok ? { data: true } : { error };
      }, (): void => undefined),
  };
}
