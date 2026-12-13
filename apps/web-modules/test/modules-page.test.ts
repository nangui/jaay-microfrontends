import { render, screen, waitFor, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ModulesPage from '../src/ModulesPage.vue';
import { changed, fakeApi, fakeRealtime, mod, session } from './fixtures.js';

const names = (list: HTMLElement) => within(list).getAllByRole('listitem').map((li) => li.querySelector('[data-name]')!.textContent);
const orderList = () => screen.findByRole('list', { name: 'Ordre des modules dans l’app' });
const previewTiles = () => names(screen.getByRole('list', { name: 'Modules sur le téléphone' }));

function setup(options: { role?: 'manager' | 'cashier'; routes?: Parameters<typeof fakeApi>[0] } = {}) {
  const { api, calls } = fakeApi(options.routes);
  const realtime = fakeRealtime();
  const navigate = vi.fn();
  render(ModulesPage, { props: { api, realtime, session: session(options.role), navigate } });
  return { calls, realtime, navigate };
}

beforeEach(() => history.replaceState(null, '', '/espace'));
afterEach(() => document.body.replaceChildren());

test('the order changes from the keyboard and is sent to the API, active modules first', async () => {
  const user = userEvent.setup();
  const { calls } = setup();
  const list = await orderList();
  expect(names(list)).toEqual(['Caisse', 'Catalogue & stock']);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Monter Caisse' }).disabled).toBe(true);

  screen.getByRole('button', { name: 'Descendre Caisse' }).focus();
  await user.keyboard('{Enter}');

  expect(names(list)).toEqual(['Catalogue & stock', 'Caisse']);
  await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ keys: ['catalog', 'till', 'credit'] }));
  // Focus follows the moved module, so the arrows can be pressed again.
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Monter Caisse' }));
});

test('a modules.changed message updates the list and the phone preview, and shows how long it took', async () => {
  const user = userEvent.setup();
  const { realtime } = setup();
  const list = await orderList();
  await user.click(screen.getByRole('button', { name: 'Descendre Caisse' }));

  realtime.last.value = changed([mod('credit', true, 1), mod('till', true, 2), mod('catalog', true, 3)]);

  await waitFor(() => expect(names(list)).toEqual(['Crédit client', 'Caisse', 'Catalogue & stock']));
  expect(previewTiles()).toEqual(['Crédit client', 'Caisse', 'Catalogue & stock']);
  expect(screen.getByRole('status').textContent).toMatch(/diffusé en .+ s aux 2 téléphones connectés/);
});

test('the buy button shows the price in FCFA and the amount Polar charges, then opens the checkout', async () => {
  const user = userEvent.setup();
  const { calls, navigate } = setup();
  const offer = await screen.findByRole('region', { name: 'Crédit client' });
  expect(offer.textContent).toContain('5 000 FCFA / mois');
  expect(offer.textContent).toMatch(/7,62\s?€/);
  // The unit stays on the price line by a stylesheet rule, not an inline style.
  const unit = within(offer).getByText('FCFA / mois');
  expect(unit.hasAttribute('style')).toBe(false);
  expect(getComputedStyle(unit).display).toBe('inline');

  await user.click(within(offer).getByRole('button', { name: 'Acheter Crédit client' }));

  await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://sandbox.polar.sh/checkout/abc'));
  expect(calls.some((c) => c.method === 'POST' && c.path === '/shops/me/modules/credit/checkout')).toBe(true);
});

test('back from Polar with ?checkout=pending, the activation state shows until the real-time message', async () => {
  history.replaceState(null, '', '/espace?checkout=pending&module=credit');
  const { realtime } = setup();
  const offer = await screen.findByRole('region', { name: 'Crédit client' });
  await waitFor(() => expect(offer.textContent).toContain('Paiement reçu, activation…'));
  expect(location.search).toBe('');
  expect(within(offer).queryByRole('button', { name: /Acheter/ })).toBeNull();

  realtime.last.value = changed([mod('till', true, 1), mod('catalog', true, 2), mod('credit', true, 3)]);

  await waitFor(() => expect(screen.queryByRole('region', { name: 'Crédit client' })).toBeNull());
  expect(names(await orderList())).toEqual(['Caisse', 'Catalogue & stock', 'Crédit client']);
  expect(screen.getByRole('status').textContent).toContain('Crédit client est actif');
});

test('back from Polar with ?checkout=failed, nothing was charged and the module can be bought again', async () => {
  history.replaceState(null, '', '/espace?checkout=failed&module=credit');
  setup();
  const offer = await screen.findByRole('region', { name: 'Crédit client' });
  expect(within(offer).getByRole('alert').textContent).toBe('Paiement non abouti, rien n’a été débité.');
  expect(within(offer).getByRole<HTMLButtonElement>('button', { name: 'Acheter Crédit client' }).disabled).toBe(false);
});

test('a cashier sees the modules and the preview, without ordering, buying, team or billing', async () => {
  setup({ role: 'cashier' });
  expect(names(await orderList())).toEqual(['Caisse', 'Catalogue & stock']);
  expect(screen.queryByRole('button', { name: /Monter|Descendre|Acheter/ })).toBeNull();
  expect(screen.queryByRole('tab')).toBeNull();
});

test('a failed reorder puts the old order back and says so', async () => {
  const user = userEvent.setup();
  setup({ routes: { 'PUT /shops/me/modules/order': () => [500, { error: { code: 'internal', message: 'x' } }] } });
  const list = await orderList();
  await user.click(screen.getByRole('button', { name: 'Descendre Caisse' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('L’ordre n’a pas été enregistré'));
  expect(names(list)).toEqual(['Caisse', 'Catalogue & stock']);
});

/** Three active modules; each PUT waits until the test settles it, with success or a network error. */
function gatedReorders() {
  const all = () => [mod('till', true, 1), mod('catalog', true, 2), mod('credit', true, 3)];
  const { api } = fakeApi({
    'GET /shops/me/modules': () => [200, { modules: all() }],
    'PUT /shops/me/modules/order': (body) => {
      const byKey = new Map(all().map((m) => [m.key, m]));
      return [200, { modules: (body as { keys: string[] }).keys.map((k, i) => ({ ...byKey.get(k as never)!, position: i + 1 })) }];
    },
  });
  const settle: ((ok: boolean) => void)[] = [];
  const put = api.PUT;
  api.PUT = (async (...args: Parameters<typeof put>) => {
    if (!(await new Promise<boolean>((r) => settle.push(r)))) throw new TypeError('Failed to fetch');
    return put(...args);
  }) as unknown as typeof put;
  render(ModulesPage, { props: { api, realtime: fakeRealtime(), session: session(), navigate: vi.fn() } });
  return settle;
}
const settled = () => new Promise((r) => setTimeout(r, 30));

test('an older reorder that fails does not undo a newer one the server saved', async () => {
  const user = userEvent.setup();
  const settle = gatedReorders();
  const list = await orderList();
  await user.click(screen.getByRole('button', { name: 'Descendre Caisse' }));
  await user.click(screen.getByRole('button', { name: 'Descendre Caisse' }));
  settle[1](true);
  await settled();
  settle[0](false);
  await settled();
  expect(names(list)).toEqual(['Catalogue & stock', 'Crédit client', 'Caisse']);
});

test('an older reorder that answers last does not overwrite the newer order', async () => {
  const user = userEvent.setup();
  const settle = gatedReorders();
  const list = await orderList();
  await user.click(screen.getByRole('button', { name: 'Descendre Caisse' }));
  await user.click(screen.getByRole('button', { name: 'Monter Caisse' }));
  settle[1](true);
  await settled();
  settle[0](true);
  await settled();
  expect(names(list)).toEqual(['Caisse', 'Catalogue & stock', 'Crédit client']);
});

test('a link back from « Polar » naming a module that is not for sale shows no purchase', async () => {
  history.replaceState(null, '', '/espace?checkout=pending&module=till');
  setup();
  await orderList();
  await settled();
  expect(screen.getByRole('status').textContent).toBe('');
  expect(screen.queryByText(/acheté à l’instant/)).toBeNull();
});
