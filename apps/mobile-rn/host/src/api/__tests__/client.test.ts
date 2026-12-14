import { createApiClient } from '../client';

const BASE = 'https://api.jaay.test';
const expired = () => json(401, { error: { code: 'token_expired', message: 'Token expired' } });

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A client whose token, renewal and sign-out are fakes; `answers` are the API's answers in order. */
function setup(answers: Array<() => Response | Promise<Response>>, renew: () => Promise<boolean> = async () => true) {
  let token = 'old-token';
  const sent: Request[] = [];
  const fetch = jest.fn(async (request: Request) => {
    sent.push(request);
    const next = answers.shift();
    if (!next) throw new Error(`unexpected request ${request.url}`);
    return next();
  });
  const renewSpy = jest.fn(async () => {
    const ok = await renew();
    if (ok) token = 'new-token';
    return ok;
  });
  const onUnauthorized = jest.fn();
  const api = createApiClient({ baseUrl: BASE, fetch, getToken: () => token, renew: renewSpy, onUnauthorized });
  return { api, sent, renew: renewSpy, onUnauthorized };
}

test('a signed-in request carries the access token; the auth routes never do', async () => {
  const { api, sent } = setup([() => json(200, { modules: [] }), () => new Response(null, { status: 204 })]);
  await api.GET('/shops/me/modules');
  await api.POST('/auth/logout', { body: { refreshToken: 'r' } });
  expect(sent[0]!.headers.get('authorization')).toBe('Bearer old-token');
  expect(sent[1]!.headers.get('authorization')).toBeNull();
});

test('token_expired: renews once, then sends the request again with the new token', async () => {
  const { api, sent, renew, onUnauthorized } = setup([expired, () => json(200, { count: 2 })]);
  const { data } = await api.GET('/catalog/alerts');
  expect(data).toEqual({ count: 2 });
  expect(renew).toHaveBeenCalledTimes(1);
  expect(sent.map((r) => r.headers.get('authorization'))).toEqual(['Bearer old-token', 'Bearer new-token']);
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('the session cannot be renewed (bad_refresh): the session is over', async () => {
  const { api, onUnauthorized } = setup([expired], async () => false);
  const { error } = await api.GET('/till/today');
  expect(error).toEqual({ error: { code: 'token_expired', message: 'Token expired' } });
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('a renewal that fails without an answer keeps the session', async () => {
  const { api, onUnauthorized } = setup([expired], async () => { throw new TypeError('Network request failed'); });
  const { error } = await api.GET('/till/today');
  expect(error).toBeDefined();
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('any other 401 on a signed-in request ends the session, without a renewal', async () => {
  const { api, renew, onUnauthorized } = setup([() => json(401, { error: { code: 'unauthorized', message: 'No' } })]);
  await api.GET('/shops/me/modules');
  expect(renew).not.toHaveBeenCalled();
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('a 401 from a sign-in is a wrong password, not an expired session', async () => {
  const { api, onUnauthorized } = setup([() => json(401, { error: { code: 'bad_credentials', message: 'No' } })]);
  await api.POST('/auth/login', { body: { login: 'a@b.sn', password: 'x' } });
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('a request that kept the old token after another renewed is only sent again', async () => {
  let release!: () => void;
  const held = new Promise<Response>((r) => (release = () => r(expired())));
  const { api, renew, sent } = setup([expired, () => held, () => json(200, { count: 0 }), () => json(200, { count: 1 })]);
  const first = api.GET('/catalog/alerts');
  const second = api.GET('/catalog/alerts');
  await first;
  release();
  await second;
  expect(renew).toHaveBeenCalledTimes(1);
  expect(sent.at(-1)!.headers.get('authorization')).toBe('Bearer new-token');
});
