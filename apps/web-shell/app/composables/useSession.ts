import type { components } from '@jaay/contract/schema';

export type Session = components['schemas']['Session'];

/** The signed-in user and tokens, kept in localStorage so a reload stays signed in. */
export function useSession() {
  const session = useState<Session | null>('session', () => {
    if (!import.meta.client) return null;
    return readSession(localStorage.getItem(SESSION_KEY));
  });

  function signIn(value: Session) {
    session.value = value;
    localStorage.setItem(SESSION_KEY, JSON.stringify(value));
  }

  function signOut() {
    session.value = null;
    localStorage.removeItem(SESSION_KEY);
  }

  /** A new access token from the refresh token; false when the session is over, throws when it could not tell. */
  async function renew(baseUrl: string): Promise<boolean> {
    const deps = { storage: localStorage, fetch: (url: string, init?: RequestInit) => fetch(url, init), locks: navigator.locks };
    const renewed = await renewSession(baseUrl, session.value?.token ?? null, deps);
    if (renewed) session.value = renewed;
    return Boolean(renewed);
  }

  /** Where a user lands after signing in: the back office for platform accounts, else the shop space. */
  const home = (value: Session | null = session.value) => (value?.user.shopId ? '/espace' : '/admin');

  return { session, signIn, signOut, renew, home };
}
