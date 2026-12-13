import { expect, test, vi } from 'vitest';
import { createApi } from '../app/utils/api-client.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('the token goes in the Authorization header', async () => {
  const fetch = vi.fn(async (_req: Request) => json(200, { id: 'u', role: 'manager', shopId: null, shopName: null, login: 'a@b.sn' }));
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => 'tok', renew: vi.fn(), onUnauthorized: vi.fn(), fetch });
  await api.GET('/me');
  expect(fetch.mock.calls[0][0].headers.get('authorization')).toBe('Bearer tok');
});

test('a 401 unauthorized on a signed-in request ends the session, without renewing', async () => {
  const onUnauthorized = vi.fn();
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => 'tok', renew: vi.fn(), onUnauthorized, fetch: async () => json(401, { error: { code: 'unauthorized', message: 'x' } }) });
  await api.GET('/me');
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

test('a 401 from a wrong password does not redirect', async () => {
  const onUnauthorized = vi.fn();
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => null, renew: vi.fn(), onUnauthorized, fetch: async () => json(401, { error: { code: 'bad_credentials', message: 'x' } }) });
  const { error } = await api.POST('/auth/login', { body: { login: 'a@b.sn', password: 'x' } });
  expect(error?.error.code).toBe('bad_credentials');
  expect(onUnauthorized).not.toHaveBeenCalled();
});

const user = { id: 'u', role: 'manager', shopId: null, shopName: null, login: 'a@b.sn' };
const expired = () => json(401, { error: { code: 'token_expired', message: 'x' } });

/** An API whose access token is 'old' until renew() makes it 'new'. */
function renewable(renewResult: boolean | Error = true) {
  let token = 'old';
  const seen: { auth: string | null; body: string }[] = [];
  const fetch = vi.fn(async (req: Request) => {
    seen.push({ auth: req.headers.get('authorization'), body: await req.text() });
    return req.headers.get('authorization') === 'Bearer new' ? json(200, user) : expired();
  });
  const renew = vi.fn(async () => {
    await new Promise((r) => setTimeout(r, 10));
    if (renewResult instanceof Error) throw renewResult;
    if (renewResult) token = 'new';
    return renewResult;
  });
  const onUnauthorized = vi.fn();
  const api = createApi({ baseUrl: 'http://api.test', getToken: () => token, renew, onUnauthorized, fetch });
  return { api, fetch, renew, onUnauthorized, seen };
}

test('an expired access token is renewed, and the request sent again with the new one', async () => {
  const { api, renew, onUnauthorized, seen } = renewable();
  const { data } = await api.GET('/me');
  expect(data).toEqual(user);
  expect(renew).toHaveBeenCalledOnce();
  expect(seen.map((s) => s.auth)).toEqual(['Bearer old', 'Bearer new']);
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('requests expiring together share one renewal', async () => {
  const { api, renew } = renewable();
  const results = await Promise.all([api.GET('/me'), api.GET('/me'), api.GET('/me')]);
  expect(results.map((r) => r.data)).toEqual([user, user, user]);
  expect(renew).toHaveBeenCalledOnce();
});

test('a request is sent again with its body', async () => {
  const { api, seen } = renewable();
  await api.PUT('/shops/me/modules/order', { body: { keys: ['till'] } });
  expect(seen.map((s) => s.body)).toEqual(['{"keys":["till"]}', '{"keys":["till"]}']);
});

test('when the renewal fails, the session ends and the request is not sent again', async () => {
  const { api, fetch, onUnauthorized } = renewable(false);
  const { error } = await api.GET('/me');
  expect(error?.error.code).toBe('token_expired');
  expect(fetch).toHaveBeenCalledOnce();
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

test('a renewal that could not reach the API keeps the session: the request just fails', async () => {
  const { api, fetch, onUnauthorized } = renewable(new Error('API unreachable'));
  const results = await Promise.all([api.GET('/me'), api.GET('/me')]);
  expect(results.map((r) => r.error?.error.code)).toEqual(['token_expired', 'token_expired']);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(onUnauthorized).not.toHaveBeenCalled();
});
