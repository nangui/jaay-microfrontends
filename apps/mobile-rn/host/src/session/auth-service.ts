// Sign-in, renewal and sign-out on the API. No React here: screens get this as a prop.
import type { ApiClient } from '../api/client';
import { call, type Result } from '../api/result';
import type { components } from '../api/schema';

type Session = components['schemas']['Session'];

export interface AuthService {
  /** The new session; `bad_credentials`, or `too_many_attempts` while the API holds sign-ins back. */
  signIn(credentials: { login: string; password: string }): Promise<Result<Session>>;
}

/** What the session store and the account sheet need beyond the sign-in screen. */
export interface SessionApi extends AuthService {
  /** A new session for the refresh token; `bad_refresh` when the API refuses it. */
  refresh(refreshToken: string): Promise<Result<Session>>;
  /** Revokes the refresh token's sign-in on the API. */
  logout(refreshToken: string): Promise<Result<void>>;
}

export function createAuthService(api: ApiClient): SessionApi {
  return {
    signIn: (credentials) => call(() => api.POST('/auth/login', { body: credentials })),
    refresh: (refreshToken) => call(() => api.POST('/auth/refresh', { body: { refreshToken } })),
    // 204 has no body, so openapi-fetch gives no data: success is read from the status.
    logout: (refreshToken) =>
      call(async () => {
        const { response, error } = await api.POST('/auth/logout', { body: { refreshToken } });
        return response.ok ? { data: true } : { error };
      }, (): void => undefined),
  };
}
