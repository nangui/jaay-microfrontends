import { expect, test, vi } from 'vitest';
import { createApp } from 'vue';
import { createApi } from '../app/utils/api-client.js';
import { createAuthService } from '../app/services/auth.js';
import { authServiceKey, useAuthService } from '../app/services/inject.js';

const user = { id: 'u1', role: 'manager', shopId: 's1', shopName: 'Boutique Ndiaye', login: '+221771234567' };
const session = { token: 't', refreshToken: 'r', expiresAt: '2026-12-13T12:15:00.000Z', user };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const refused = (status: number, code: string) => () => json(status, { error: { code, message: 'x' } });
const offline = () => { throw new TypeError('Failed to fetch'); };

/** The real API client on a fake network: what each request sent, and the answer it gets. */
function fakeApi(answer: () => Response) {
  const sent: { method: string; path: string; body: unknown }[] = [];
  const fetch = vi.fn(async (request: Request) => {
    sent.push({ method: request.method, path: new URL(request.url).pathname, body: await request.clone().json() });
    return answer();
  });
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => null, renew: vi.fn(), onUnauthorized: vi.fn(), fetch });
  return { api, sent };
}

const credentials = { login: '+221771234567', password: 'pikine-2026' };
const account = { shopName: 'Boutique Ndiaye', ...credentials };

test('signIn sends the credentials and gives the session', async () => {
  const { api, sent } = fakeApi(() => json(200, session));
  expect(await createAuthService(api).signIn(credentials)).toEqual({ ok: true, data: session });
  expect(sent).toEqual([{ method: 'POST', path: '/auth/login', body: credentials }]);
});

test('signIn gives bad_credentials, too_many_attempts, or network', async () => {
  const signIn = (answer: () => Response) => createAuthService(fakeApi(answer).api).signIn(credentials);
  expect(await signIn(refused(401, 'bad_credentials'))).toEqual({ ok: false, error: 'bad_credentials' });
  expect(await signIn(refused(429, 'too_many_attempts'))).toEqual({ ok: false, error: 'too_many_attempts' });
  expect(await signIn(offline)).toEqual({ ok: false, error: 'network' });
});

test('signUp sends the shop and account and gives the session', async () => {
  const { api, sent } = fakeApi(() => json(201, session));
  expect(await createAuthService(api).signUp(account)).toEqual({ ok: true, data: session });
  expect(sent).toEqual([{ method: 'POST', path: '/auth/signup', body: account }]);
});

test('signUp gives login_taken, invalid, too_many_attempts, or network', async () => {
  const signUp = (answer: () => Response) => createAuthService(fakeApi(answer).api).signUp(account);
  expect(await signUp(refused(409, 'login_taken'))).toEqual({ ok: false, error: 'login_taken' });
  expect(await signUp(refused(422, 'invalid'))).toEqual({ ok: false, error: 'invalid' });
  expect(await signUp(refused(429, 'too_many_attempts'))).toEqual({ ok: false, error: 'too_many_attempts' });
  expect(await signUp(offline)).toEqual({ ok: false, error: 'network' });
});

test('logout revokes the refresh token: 204 is a success, an error code or network a failure', async () => {
  const { api, sent } = fakeApi(() => new Response(null, { status: 204 }));
  expect(await createAuthService(api).logout('r')).toEqual({ ok: true, data: undefined });
  expect(sent).toEqual([{ method: 'POST', path: '/auth/logout', body: { refreshToken: 'r' } }]);
  expect(await createAuthService(fakeApi(refused(422, 'invalid')).api).logout('r')).toEqual({ ok: false, error: 'invalid' });
  expect(await createAuthService(fakeApi(offline).api).logout('r')).toEqual({ ok: false, error: 'network' });
});

test('useAuthService gives the provided service, and says what is missing otherwise', () => {
  const app = createApp({});
  const service = createAuthService(fakeApi(offline).api);
  app.provide(authServiceKey, service);
  expect(app.runWithContext(useAuthService)).toBe(service);
  expect(() => createApp({}).runWithContext(useAuthService)).toThrow(/no AuthService provided/);
});
