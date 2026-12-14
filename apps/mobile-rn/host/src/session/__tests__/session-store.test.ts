import { createSessionStore, type SecureStorage } from '../session-store';
import type { Result } from '../../api/result';
import { session, type Session } from '../../testing/fixtures';

const renewed: Session = { ...session, token: 'renewed-access-token', refreshToken: 'renewed-refresh-token' };

/** The device's secure storage, faked in memory. */
function fakeStorage(stored: string | null = null) {
  const kept = { value: stored };
  const storage = {
    get value() { return kept.value; },
    read: jest.fn(async (): Promise<string | null> => kept.value),
    write: jest.fn(async (value: string) => { kept.value = value; }),
    clear: jest.fn(async () => { kept.value = null; }),
  };
  return storage satisfies SecureStorage;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

test('restores the session kept on the device, and nothing from a corrupted entry', async () => {
  expect(await createSessionStore({ storage: fakeStorage(JSON.stringify(session)), refresh: jest.fn() }).restore()).toEqual(session);
  expect(await createSessionStore({ storage: fakeStorage('{"token":1}'), refresh: jest.fn() }).restore()).toBeNull();
  expect(await createSessionStore({ storage: fakeStorage(null), refresh: jest.fn() }).restore()).toBeNull();
});

test('a storage that cannot be read is no session, not a crash', async () => {
  const storage = fakeStorage();
  storage.read.mockRejectedValueOnce(new Error('Keychain locked'));
  expect(await createSessionStore({ storage, refresh: jest.fn() }).restore()).toBeNull();
});

test('signing in keeps the session on the device; signing out removes it and tells the listeners', async () => {
  const storage = fakeStorage();
  const store = createSessionStore({ storage, refresh: jest.fn() });
  const listener = jest.fn();
  store.subscribe(listener);
  await store.signIn(session);
  expect(store.current()).toEqual(session);
  expect(JSON.parse(storage.value!)).toEqual(session);
  await store.signOut();
  expect(store.current()).toBeNull();
  expect(storage.value).toBeNull();
  expect(listener.mock.calls).toEqual([[session], [null]]);
});

test('renews with the refresh token and keeps the new session', async () => {
  const storage = fakeStorage();
  const refresh = jest.fn(async (): Promise<Result<Session>> => ({ ok: true, data: renewed }));
  const store = createSessionStore({ storage, refresh });
  await store.signIn(session);
  expect(await store.renew()).toBe(true);
  expect(refresh).toHaveBeenCalledWith(session.refreshToken);
  expect(store.current()).toEqual(renewed);
  expect(JSON.parse(storage.value!)).toEqual(renewed);
});

test('one renewal at a time: callers that expire together share it', async () => {
  const answer = deferred<Result<Session>>();
  const refresh = jest.fn(() => answer.promise);
  const store = createSessionStore({ storage: fakeStorage(), refresh });
  await store.signIn(session);
  const both = Promise.all([store.renew(), store.renew()]);
  answer.resolve({ ok: true, data: renewed });
  expect(await both).toEqual([true, true]);
  expect(refresh).toHaveBeenCalledTimes(1);
});

test('a refused refresh token (bad_refresh) ends the session', async () => {
  const storage = fakeStorage();
  const store = createSessionStore({ storage, refresh: jest.fn(async () => ({ ok: false as const, error: 'bad_refresh' as const })) });
  await store.signIn(session);
  expect(await store.renew()).toBe(false);
  expect(store.current()).toBeNull();
  expect(storage.value).toBeNull();
});

test('a renewal without an answer (network, 5xx) throws and keeps the session', async () => {
  for (const error of ['network', 'internal'] as const) {
    const storage = fakeStorage();
    const store = createSessionStore({ storage, refresh: jest.fn(async () => ({ ok: false as const, error })) });
    await store.signIn(session);
    await expect(store.renew()).rejects.toThrow();
    expect(store.current()).toEqual(session);
    expect(JSON.parse(storage.value!)).toEqual(session);
  }
});

test('signing out during a renewal drops the renewed session', async () => {
  const answer = deferred<Result<Session>>();
  const storage = fakeStorage();
  const store = createSessionStore({ storage, refresh: () => answer.promise });
  await store.signIn(session);
  const renewal = store.renew();
  await store.signOut();
  answer.resolve({ ok: true, data: renewed });
  expect(await renewal).toBe(false);
  expect(store.current()).toBeNull();
  expect(storage.value).toBeNull();
});

test('nothing to renew without a session', async () => {
  const refresh = jest.fn();
  expect(await createSessionStore({ storage: fakeStorage(), refresh }).renew()).toBe(false);
  expect(refresh).not.toHaveBeenCalled();
});
