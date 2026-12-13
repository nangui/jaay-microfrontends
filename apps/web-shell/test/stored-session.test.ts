import { expect, test, vi } from 'vitest';
import { readSession, renewSession, SESSION_KEY } from '../app/utils/stored-session.js';

const user = { id: 'u1', role: 'manager', shopId: 's1', shopName: 'Boutique', login: '+221771234567' };
const later = (s: number) => new Date(Date.now() + s * 1000).toISOString();
const good = { token: 't', refreshToken: 'r', expiresAt: later(900), user };

test('a stored session is used only when it has its tokens and a user', () => {
  expect(readSession(JSON.stringify(good))).toEqual(good);
  const older = JSON.stringify({ token: 't', user });
  for (const raw of [null, '', 'not json', 'null', '"str"', '{}', '{"token":"x"}', '{"token":"x","user":null}', '{"token":1,"user":{}}', older]) {
    expect(readSession(raw)).toBeNull();
  }
});

function storage(value: object | null) {
  const map = new Map<string, string>(value ? [[SESSION_KEY, JSON.stringify(value)]] : []);
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}
const renewed = { token: 't2', refreshToken: 'r2', expiresAt: later(900), user };

test('renewal trades the stored refresh token and stores the new session', async () => {
  const store = storage(good);
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(renewed), { status: 200 }));
  expect(await renewSession('http://api.test', 't', { storage: store, fetch })).toEqual(renewed);
  expect(fetch.mock.calls[0][0]).toBe('http://api.test/auth/refresh');
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ refreshToken: 'r' });
  expect(readSession(store.getItem(SESSION_KEY))).toEqual(renewed);
});

test('a session another tab has just renewed is taken as is: the spent refresh token is not replayed', async () => {
  const fetch = vi.fn();
  expect(await renewSession('http://api.test', 't', { storage: storage(renewed), fetch })).toEqual(renewed);
  expect(fetch).not.toHaveBeenCalled();
});

test('a refused renewal, or no stored session, gives null', async () => {
  const refused = async () => new Response(JSON.stringify({ error: { code: 'bad_refresh', message: 'x' } }), { status: 401 });
  expect(await renewSession('http://api.test', 't', { storage: storage(good), fetch: refused })).toBeNull();
  expect(await renewSession('http://api.test', 't', { storage: storage(null), fetch: vi.fn() })).toBeNull();
});

test('a renewal that fails for another reason than 401 throws and keeps the stored session', async () => {
  for (const fetch of [
    async () => new Response('{}', { status: 500 }),
    async () => { throw new TypeError('Failed to fetch'); },
  ]) {
    const store = storage(good);
    await expect(renewSession('http://api.test', 't', { storage: store, fetch })).rejects.toThrow();
    expect(readSession(store.getItem(SESSION_KEY))).toEqual(good);
  }
});

test('signing out while a renewal is pending stays signed out', async () => {
  const store = storage(good);
  let answer!: (res: Response) => void;
  const fetch = () => new Promise<Response>((resolve) => (answer = resolve));
  const pending = renewSession('http://api.test', 't', { storage: store, fetch });
  await Promise.resolve();
  store.removeItem(SESSION_KEY);
  answer(new Response(JSON.stringify(renewed), { status: 200 }));
  expect(await pending).toBeNull();
  expect(store.getItem(SESSION_KEY)).toBeNull();
});

test('tabs renew one at a time through a Web Lock', async () => {
  const request = vi.fn((_name: string, fn: () => Promise<unknown>) => fn());
  const fetch = async () => new Response(JSON.stringify(renewed), { status: 200 });
  await renewSession('http://api.test', 't', { storage: storage(good), fetch, locks: { request } });
  expect(request).toHaveBeenCalledWith('jaay.session.renew', expect.any(Function));
});
