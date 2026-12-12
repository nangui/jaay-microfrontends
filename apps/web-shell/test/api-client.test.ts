import { expect, test, vi } from 'vitest';
import { createApi } from '../app/utils/api-client.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('the token goes in the Authorization header', async () => {
  const fetch = vi.fn(async (_req: Request) => json(200, { id: 'u', role: 'manager', shopId: null, shopName: null, login: 'a@b.sn' }));
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => 'tok', onUnauthorized: vi.fn(), fetch });
  await api.GET('/me');
  expect(fetch.mock.calls[0][0].headers.get('authorization')).toBe('Bearer tok');
});

test('a 401 on a signed-in request ends the session', async () => {
  const onUnauthorized = vi.fn();
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => 'tok', onUnauthorized, fetch: async () => json(401, { error: { code: 'unauthorized', message: 'x' } }) });
  await api.GET('/me');
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

test('a 401 from a wrong password does not redirect', async () => {
  const onUnauthorized = vi.fn();
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => null, onUnauthorized, fetch: async () => json(401, { error: { code: 'bad_credentials', message: 'x' } }) });
  const { error } = await api.POST('/auth/login', { body: { login: 'a@b.sn', password: 'x' } });
  expect(error?.error.code).toBe('bad_credentials');
  expect(onUnauthorized).not.toHaveBeenCalled();
});
