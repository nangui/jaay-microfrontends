import { act, render, screen, userEvent } from '@testing-library/react-native';
import type { SocketLike } from '../realtime/realtime-client';

// The real monitor reports to Sentry; its native SDK has no place in these tests.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn(), metrics: { distribution: jest.fn() } }));
import App, { createServices, Root } from '../App';
import { session, shopModules, tillDay } from '../testing/fixtures';

/** The API, faked by route; records what the app sent. */
function fakeApi(routes: Record<string, () => Response>) {
  const sent: Request[] = [];
  const fetch = jest.fn(async (request: Request) => {
    sent.push(request);
    const route = routes[`${request.method} ${new URL(request.url).pathname}`];
    if (!route) throw new TypeError('Network request failed');
    return route();
  });
  return { fetch, sent };
}
const json = (status: number, body?: unknown) => () =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function memoryStorage(value: string | null = null) {
  const kept = { value };
  return {
    kept,
    read: async () => kept.value,
    write: async (next: string) => { kept.value = next; },
    clear: async () => { kept.value = null; },
  };
}

const shop = {
  'GET /shops/me/modules': json(200, { modules: shopModules() }),
  'GET /till/today': json(200, tillDay),
  'GET /catalog/alerts': json(200, { count: 0 }),
};

test('the app starts on the sign-in screen when no session is kept', async () => {
  await render(<App />);
  expect(await screen.findByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
});

test('signing in opens the shop and keeps the session on the device', async () => {
  const api = fakeApi({ 'POST /auth/login': json(200, session), ...shop });
  const storage = memoryStorage();
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage, fetch: api.fetch })} />);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Téléphone ou e-mail'), 'awa.diop@example.sn');
  await user.type(screen.getByLabelText('Mot de passe'), 'secret-pass');
  await user.press(screen.getByRole('button', { name: 'Se connecter' }));
  expect(await screen.findByRole('header', { name: 'Boutique Awa Diop' })).toBeOnTheScreen();
  expect(JSON.parse(storage.kept.value!)).toEqual(session);
  expect(api.sent.find((r) => r.url.endsWith('/shops/me/modules'))!.headers.get('authorization')).toBe(`Bearer ${session.token}`);
});

test('a kept session opens the shop; « Se déconnecter » revokes it and comes back to sign-in', async () => {
  const api = fakeApi({ ...shop, 'POST /auth/logout': json(204) });
  const storage = memoryStorage(JSON.stringify(session));
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage, fetch: api.fetch })} />);
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Compte' }));
  await user.press(screen.getByRole('button', { name: 'Se déconnecter' }));
  expect(await screen.findByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
  expect(storage.kept.value).toBeNull();
  const logout = api.sent.find((r) => r.url.endsWith('/auth/logout'))!;
  expect(await logout.json()).toEqual({ refreshToken: session.refreshToken });
});

test('an expired session that cannot be renewed (bad_refresh) comes back to sign-in', async () => {
  const api = fakeApi({
    'GET /shops/me/modules': json(401, { error: { code: 'token_expired', message: 'Token expired' } }),
    'POST /auth/refresh': json(401, { error: { code: 'bad_refresh', message: 'Bad refresh token' } }),
  });
  const storage = memoryStorage(JSON.stringify(session));
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage, fetch: api.fetch })} />);
  expect(await screen.findByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
  expect(storage.kept.value).toBeNull();
});

test('a renewal without an answer keeps the session: the shop says Jaay cannot be reached', async () => {
  const api = fakeApi({ 'GET /shops/me/modules': json(401, { error: { code: 'token_expired', message: 'Token expired' } }) });
  const storage = memoryStorage(JSON.stringify(session));
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage, fetch: api.fetch })} />);
  expect(await screen.findByText('Impossible de joindre Jaay')).toBeOnTheScreen();
  expect(JSON.parse(storage.kept.value!)).toEqual(session);
});

test('the bubbles pop in on the launch\'s sign-in screen, never after a sign-out', async () => {
  const first = await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage: memoryStorage(), fetch: fakeApi({}).fetch })} />);
  expect(await screen.findByTestId('bubble 0')).toHaveStyle({ opacity: 0 });
  await first.unmount();

  const api = fakeApi({ ...shop, 'POST /auth/logout': json(204) });
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage: memoryStorage(JSON.stringify(session)), fetch: api.fetch })} />);
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Compte' }));
  await user.press(screen.getByRole('button', { name: 'Se déconnecter' }));
  expect(await screen.findByTestId('bubble 0')).toHaveStyle({ opacity: 1 });
});

/** Sockets faked by hand, opened by the realtime client of the services. */
function fakeSockets() {
  const all: Array<SocketLike & { url: string; sent: string[]; close: jest.Mock }> = [];
  const createSocket = (url: string) => {
    const socket = { url, sent: [] as string[], onopen: null, onmessage: null, onclose: null, send(data: string) { socket.sent.push(data); }, close: jest.fn() } as SocketLike & { url: string; sent: string[]; close: jest.Mock };
    all.push(socket);
    return socket;
  };
  return { all, createSocket };
}

test('the shop connects to /ws with the access token; « Se déconnecter » closes the socket', async () => {
  const sockets = fakeSockets();
  const api = fakeApi({ ...shop, 'POST /auth/logout': json(204) });
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage: memoryStorage(JSON.stringify(session)), fetch: api.fetch, createSocket: sockets.createSocket })} />);
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Compte' }));
  expect(sockets.all).toHaveLength(1);
  expect(sockets.all[0]!.url).toBe('wss://api.jaay.test/ws');
  await act(() => sockets.all[0]!.onopen!());
  expect(JSON.parse(sockets.all[0]!.sent[0]!)).toEqual({ type: 'auth', token: session.token });
  await user.press(screen.getByRole('button', { name: 'Se déconnecter' }));
  expect(await screen.findByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
  expect(sockets.all[0]!.close).toHaveBeenCalled();
});

test('requests and the socket expiring together wait on one renewal: a single POST /auth/refresh', async () => {
  const renewed = { ...session, token: 'tok-renewed', refreshToken: 'refresh-renewed' };
  let answerRefresh!: () => void;
  const refreshed = new Promise<void>((resolve) => { answerRefresh = () => resolve(); });
  const expired = json(401, { error: { code: 'token_expired', message: 'Token expired' } });
  const byToken = (fresh: () => Response) => (request: Request) => request.headers.get('authorization') === 'Bearer tok-renewed' ? fresh() : expired();
  const sent: Request[] = [];
  const fetch = jest.fn(async (request: Request) => {
    sent.push(request);
    const route = `${request.method} ${new URL(request.url).pathname}`;
    if (route === 'POST /auth/refresh') return refreshed.then(json(200, renewed));
    const fresh = { 'GET /shops/me/modules': shop['GET /shops/me/modules'], 'GET /till/today': shop['GET /till/today'], 'GET /catalog/alerts': shop['GET /catalog/alerts'] }[route];
    if (!fresh) throw new TypeError('Network request failed');
    return byToken(fresh)(request);
  });
  const sockets = fakeSockets();
  const services = createServices({ apiUrl: 'https://api.jaay.test', storage: memoryStorage(JSON.stringify(session)), fetch, createSocket: sockets.createSocket });
  await render(<Root services={services} />);
  await act(async () => {
    await new Promise<void>((resolve) => setTimeout(() => resolve(), 0));
    sockets.all[0]!.onclose!({ code: 4440 });
    answerRefresh();
  });
  expect(await screen.findByText('Ventes du jour')).toBeOnTheScreen();
  expect(sent.filter((r) => r.url.endsWith('/auth/refresh'))).toHaveLength(1);
  expect(sockets.all).toHaveLength(2);
  expect(screen.queryByRole('header', { name: 'Jaay' })).toBeNull();
});

test('the socket refused (4401): back to sign-in', async () => {
  const sockets = fakeSockets();
  await render(<Root services={createServices({ apiUrl: 'https://api.jaay.test', storage: memoryStorage(JSON.stringify(session)), fetch: fakeApi(shop).fetch, createSocket: sockets.createSocket })} />);
  await screen.findByText('Ventes du jour');
  await act(() => sockets.all[0]!.onclose!({ code: 4401 }));
  expect(await screen.findByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
});
