import { render, screen, userEvent } from '@testing-library/react-native';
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
