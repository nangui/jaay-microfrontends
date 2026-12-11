import type { components } from '@jaay/contract/schema';

type Session = components['schemas']['Session'];

/** The session saved in localStorage, or null when it is missing, corrupted or from an older shape. */
export function readSession(raw: string | null): Session | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    const user = value?.user;
    const ok = typeof value?.token === 'string' && typeof user === 'object' && user !== null
      && typeof user.id === 'string' && typeof user.role === 'string' && typeof user.login === 'string';
    return ok ? value : null;
  } catch {
    return null;
  }
}
