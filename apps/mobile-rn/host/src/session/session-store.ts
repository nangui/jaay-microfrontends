// The signed-in session: held in memory, kept in the device's secure storage. No React here.
// Renewal mirrors apps/web-shell/app/utils/stored-session.ts, with one renewal in flight for the
// whole app: requests (and, from task 11, the realtime connection) that expire together wait for
// it, since a refresh token sent twice revokes the whole sign-in.
import type { Result } from '../api/result';
import type { components } from '../api/schema';

export type Session = components['schemas']['Session'];

/** One string kept by the device: iOS Keychain, Android Keystore (see keychain-storage.ts). */
export interface SecureStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  clear(): Promise<void>;
}

export interface SessionStore {
  current(): Session | null;
  /** The session kept on the device, at start-up; null when missing, corrupted or unreadable. */
  restore(): Promise<Session | null>;
  signIn(session: Session): Promise<void>;
  signOut(): Promise<void>;
  /** A new access token: false when the session is over (bad_refresh), throws when no answer came. */
  renew(): Promise<boolean>;
  subscribe(listener: (session: Session | null) => void): () => void;
}

interface Deps {
  storage: SecureStorage;
  refresh: (refreshToken: string) => Promise<Result<Session>>;
}

/** The kept session, or null when it is corrupted or from an older shape. */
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

export function createSessionStore({ storage, refresh }: Deps): SessionStore {
  let session: Session | null = null;
  let renewing: Promise<boolean> | null = null;
  const listeners = new Set<(session: Session | null) => void>();

  function set(value: Session | null) {
    session = value;
    listeners.forEach((listener) => listener(value));
  }

  async function signOut() {
    set(null);
    await storage.clear().catch(() => undefined);
  }

  async function run(): Promise<boolean> {
    const held = session;
    if (!held) return false;
    const result = await refresh(held.refreshToken);
    // Signed out (or signed in again) meanwhile: what holds now wins, the renewal is dropped.
    if (session !== held) return session !== null;
    if (!result.ok) {
      if (result.error === 'bad_refresh') {
        await signOut();
        return false;
      }
      throw new Error(`session renewal failed: ${result.error}`);
    }
    set(result.data);
    await storage.write(JSON.stringify(result.data));
    return true;
  }

  return {
    current: () => session,
    async restore() {
      const kept = readSession(await storage.read().catch(() => null));
      set(kept);
      return kept;
    },
    async signIn(value) {
      set(value);
      await storage.write(JSON.stringify(value));
    },
    signOut,
    renew: () => (renewing ??= run().finally(() => (renewing = null))),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
