import { createApiClient } from '../../api/client';
import { createAuthService } from '../auth-service';
import { fakeFetch, session } from '../../testing/fixtures';

const credentials = { login: 'awa.diop@example.sn', password: 'secret-pass' };

function serviceAnswering(fetch: (request: Request) => Promise<Response>) {
  return createAuthService(createApiClient({ baseUrl: 'https://api.jaay.test', fetch }));
}

test('signs in with POST /auth/login and gives the session', async () => {
  const fetch = fakeFetch(200, session);
  const result = await serviceAnswering(fetch).signIn(credentials);
  expect(result).toEqual({ ok: true, data: session });
  const request = fetch.mock.calls[0]![0];
  expect(request.method).toBe('POST');
  expect(request.url).toBe('https://api.jaay.test/auth/login');
  expect(await request.json()).toEqual(credentials);
});

test('a wrong password is the contract code bad_credentials, not a status', async () => {
  const result = await serviceAnswering(fakeFetch(401, { error: { code: 'bad_credentials', message: 'Bad credentials' } })).signIn(credentials);
  expect(result).toEqual({ ok: false, error: 'bad_credentials' });
});

test('sign-ins held back by the API are too_many_attempts', async () => {
  const result = await serviceAnswering(fakeFetch(429, { error: { code: 'too_many_attempts', message: 'Too many attempts' } })).signIn(credentials);
  expect(result).toEqual({ ok: false, error: 'too_many_attempts' });
});

test('no answer at all is network', async () => {
  const result = await serviceAnswering(jest.fn(async () => { throw new TypeError('Network request failed'); })).signIn(credentials);
  expect(result).toEqual({ ok: false, error: 'network' });
});

test('renews with POST /auth/refresh; a refused refresh token is bad_refresh', async () => {
  const fetch = fakeFetch(200, session);
  expect(await serviceAnswering(fetch).refresh('example-refresh-token')).toEqual({ ok: true, data: session });
  const request = fetch.mock.calls[0]![0];
  expect(request.url).toBe('https://api.jaay.test/auth/refresh');
  expect(await request.json()).toEqual({ refreshToken: 'example-refresh-token' });

  const refused = await serviceAnswering(fakeFetch(401, { error: { code: 'bad_refresh', message: 'Bad refresh token' } })).refresh('spent');
  expect(refused).toEqual({ ok: false, error: 'bad_refresh' });
});

test('signs out with POST /auth/logout, which answers 204 without a body', async () => {
  const fetch = jest.fn(async (_request: Request) => new Response(null, { status: 204 }));
  expect(await serviceAnswering(fetch).logout('example-refresh-token')).toEqual({ ok: true, data: undefined });
  const request = fetch.mock.calls[0]![0];
  expect(request.url).toBe('https://api.jaay.test/auth/logout');
  expect(await request.json()).toEqual({ refreshToken: 'example-refresh-token' });
});
