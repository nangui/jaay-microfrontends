import type { components } from '@jaay/contract/schema';

type Session = components['schemas']['Session'];

export const SESSION_KEY = 'jaay.session';

/** The session saved in localStorage, or null when it is missing, corrupted or from an older shape. */
export function readSession(raw: string | null): Session | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    const user = value?.user;
    const ok = typeof value?.token === 'string' && typeof value?.refreshToken === 'string' && typeof value?.expiresAt === 'string'
      && typeof user === 'object' && user !== null
      && typeof user.id === 'string' && typeof user.role === 'string' && typeof user.login === 'string';
    return ok ? value : null;
  } catch {
    return null;
  }
}

interface RenewDeps {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  locks?: { request<T>(name: string, fn: () => Promise<T>): Promise<T> };
}

/**
 * Trades the stored refresh token for a new session and stores it; null when the API refuses it
 * (401: the session is over). Any other failure (network, 5xx) throws and keeps the stored
 * session, so a later renewal can try again. Tabs share
 * the stored session, so they renew one at a time (Web Locks): a tab that waited finds the session
 * another tab has just renewed and takes it, instead of replaying a spent refresh token, which
 * would revoke the whole sign-in. `held` is the access token that was refused.
 */
export function renewSession(baseUrl: string, held: string | null, deps: RenewDeps): Promise<Session | null> {
  const run = async () => {
    const stored = readSession(deps.storage.getItem(SESSION_KEY));
    if (!stored) return null;
    if (stored.token !== held && Date.parse(stored.expiresAt) > Date.now() + 30_000) return stored;
    const res = await deps.fetch(`${baseUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: stored.refreshToken }),
    });
    if (res.status === 401) return null;
    const session = res.ok ? readSession(await res.text()) : null;
    if (!session) throw new Error(`session renewal failed: ${res.status}`);
    // Signed out (or signed in again) meanwhile: what is stored now wins, the renewal is dropped.
    const now = readSession(deps.storage.getItem(SESSION_KEY));
    if (now?.refreshToken !== stored.refreshToken) return now;
    deps.storage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  };
  return deps.locks ? deps.locks.request('jaay.session.renew', run) : run();
}
