import type { components } from '@jaay/contract/schema';

export type Session = components['schemas']['Session'];

const KEY = 'jaay.session';

/** The signed-in user and token, kept in localStorage so a reload stays signed in. */
export function useSession() {
  const session = useState<Session | null>('session', () => {
    if (!import.meta.client) return null;
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  });

  function signIn(value: Session) {
    session.value = value;
    localStorage.setItem(KEY, JSON.stringify(value));
  }

  function signOut() {
    session.value = null;
    localStorage.removeItem(KEY);
  }

  /** Where a user lands after signing in: the back office for platform accounts, else the shop space. */
  const home = (value: Session | null = session.value) => (value?.user.shopId ? '/espace' : '/admin');

  return { session, signIn, signOut, home };
}
