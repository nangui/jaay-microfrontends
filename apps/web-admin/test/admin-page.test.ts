import { fireEvent, render, screen, waitFor, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import AdminPage from '../src/AdminPage.vue';
import { fakeApi, NDIAYE, PAGE, session, type Call } from './fixtures.js';

afterEach(() => document.body.replaceChildren());

function setup(role: 'super_admin' | 'demo' = 'super_admin', routes?: Parameters<typeof fakeApi>[0]) {
  const { api, calls } = fakeApi(routes);
  render(AdminPage, { props: { api, session: session(role) } });
  return calls;
}
const sw = (name: string) => screen.findByRole<HTMLButtonElement>('switch', { name });
const patches = (calls: Call[]) => calls.filter((c) => c.method === 'PATCH');

test('a switch calls PATCH /admin/shops/{id}/modules/{key} and updates the table', async () => {
  const user = userEvent.setup();
  const calls = setup();
  const credit = await sw('Crédit client');
  expect(credit.getAttribute('aria-checked')).toBe('false');

  await user.click(credit);

  await waitFor(() => expect(credit.getAttribute('aria-checked')).toBe('true'));
  expect(screen.getByText('Crédit client activé pour Boutique Ndiaye.')).toBeTruthy();
  expect(patches(calls)).toEqual([{ method: 'PATCH', path: `/admin/shops/${NDIAYE}/modules/credit`, query: '', body: { active: true } }]);
  const row = screen.getByRole('row', { name: /Boutique Ndiaye/ });
  expect(within(row).getByText('Crédit').getAttribute('data-active')).toBe('true');
});

test('choosing another shop shows its modules and its app order', async () => {
  const user = userEvent.setup();
  setup();
  await sw('Crédit client');
  await user.click(screen.getByRole('button', { name: 'Épicerie Sarr' }));
  await screen.findByRole('heading', { name: 'Épicerie Sarr' });
  const tiles = within(screen.getByRole('list', { name: 'Modules sur le téléphone' })).getAllByRole('listitem');
  expect(tiles.map((t) => t.querySelector('[data-name]')!.textContent)).toEqual(['Catalogue & stock', 'Caisse']);
});

test('the demo account sees a read-only banner and disabled switches', async () => {
  const user = userEvent.setup();
  const calls = setup('demo');
  expect((await screen.findByRole('status')).textContent).toBe('Compte démo : lecture seule. Les interrupteurs sont désactivés.');
  const credit = await sw('Crédit client');
  expect(credit.disabled).toBe(true);
  await user.click(credit);
  expect(patches(calls)).toEqual([]);
});

test('a refused change puts the switch back and says why', async () => {
  const user = userEvent.setup();
  setup('super_admin', { [`PATCH /admin/shops/${NDIAYE}/modules/credit`]: () => [500, { error: { code: 'internal', message: 'x' } }] });
  const credit = await sw('Crédit client');
  await user.click(credit);
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Crédit client n’a pas été modifié'));
  expect(credit.getAttribute('aria-checked')).toBe('false');
});

test('the sales history renders at most 60 rows and loads the next page at the end of the scroll', async () => {
  const user = userEvent.setup();
  const calls = setup();
  await user.click(await screen.findByRole('tab', { name: 'Ventes' }));
  const list = await screen.findByRole('list', { name: 'Historique des ventes' });
  await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0));
  expect(within(list).getAllByRole('listitem').length).toBeLessThanOrEqual(60);

  const scroller = list.parentElement!;
  scroller.scrollTop = PAGE * 44 - 560;
  await fireEvent.scroll(scroller);

  await waitFor(() => expect(calls.filter((c) => c.path === '/admin/sales').map((c) => c.query)).toContain('?cursor=1&limit=200'));
  const rows = within(list).getAllByRole('listitem');
  expect(rows.length).toBeLessThanOrEqual(60);
  expect(Number(rows[0].getAttribute('aria-posinset'))).toBeGreaterThan(100);
});

test('the users list loads the next page on demand', async () => {
  const user = userEvent.setup();
  setup();
  await user.click(await screen.findByRole('tab', { name: 'Utilisateurs' }));
  await screen.findByText('+221771234567');
  expect(screen.queryByText('Chargement…')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Charger plus' }));
  await screen.findByText('fatou@jaay.example');
  expect(screen.queryByRole('button', { name: 'Charger plus' })).toBeNull();
});

test('a switch answered after choosing another shop changes the shop it was sent for, not the one on screen', async () => {
  const user = userEvent.setup();
  const { api } = fakeApi();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  // PATCH is generic over its path, so its Parameters resolve to never: forward the arguments untyped.
  const patch = api.PATCH as (...args: unknown[]) => Promise<unknown>;
  api.PATCH = (async (...args: unknown[]) => (await gate, patch(...args))) as typeof api.PATCH;
  render(AdminPage, { props: { api, session: session() } });

  await user.click(await sw('Crédit client'));
  await user.click(screen.getByRole('button', { name: 'Épicerie Sarr' }));
  await screen.findByRole('heading', { name: 'Épicerie Sarr' });
  await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(3));
  release();
  await new Promise((r) => setTimeout(r, 50));

  expect(screen.queryByText(/activé pour Épicerie Sarr/)).toBeNull();
  expect((await sw('Crédit client')).getAttribute('aria-checked')).toBe('false');
  expect(within(screen.getByRole('row', { name: /Épicerie Sarr/ })).getByText('Crédit').getAttribute('data-active')).toBe('false');
  expect(within(screen.getByRole('row', { name: /Boutique Ndiaye/ })).getByText('Crédit').getAttribute('data-active')).toBe('true');
});
