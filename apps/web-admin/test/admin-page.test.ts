import { fireEvent, render, screen, waitFor, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { defineComponent, h } from 'vue';
import AdminPage from '../src/AdminPage.vue';
import AdminView from '../src/AdminView.vue';
import SalesHistory from '../src/SalesHistory.vue';
import ShopsTable from '../src/ShopsTable.vue';
import ShopPanel from '../src/ShopPanel.vue';
import UsersList from '../src/UsersList.vue';
import type { AdminService } from '../src/services/admin.js';
import { adminServiceKey, useAdminService } from '../src/services/inject.js';
import { fakeApi, fakeService, NDIAYE, PAGE, session } from './fixtures.js';

afterEach(() => document.body.replaceChildren());

/** The back-office screen with a fake service provided, as AdminPage provides the real one. */
function setup(role: 'super_admin' | 'demo' = 'super_admin', overrides?: Partial<AdminService>) {
  const service = fakeService(overrides);
  render(AdminView, { props: { session: session(role) }, global: { provide: { [adminServiceKey]: service } } });
  return service;
}
/** A child view alone, with the service provided. */
function child(component: Parameters<typeof render>[0], props: Record<string, unknown>, service: AdminService) {
  render(component, { props, global: { provide: { [adminServiceKey]: service } } });
}
const sw = (name: string) => screen.findByRole<HTMLButtonElement>('switch', { name });

test('AdminPage provides a service built on the api it is given', async () => {
  const { api, calls } = fakeApi();
  render(AdminPage, { props: { api, session: session() } });
  await screen.findByRole('row', { name: /Boutique Ndiaye/ });
  expect(calls.map((c) => `${c.method} ${c.path}`)).toContain('GET /admin/shops');
});

test('a switch sets the module and updates the table', async () => {
  const user = userEvent.setup();
  const service = setup();
  const credit = await sw('Crédit client');
  expect(credit.getAttribute('aria-checked')).toBe('false');

  await user.click(credit);

  await waitFor(() => expect(credit.getAttribute('aria-checked')).toBe('true'));
  expect(screen.getByText('Crédit client activé pour Boutique Ndiaye.')).toBeTruthy();
  expect(service.setModule.mock.calls).toEqual([[NDIAYE, 'credit', true]]);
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
  const service = setup('demo');
  expect((await screen.findByRole('status')).textContent).toBe('Compte démo : lecture seule. Les interrupteurs sont désactivés.');
  const credit = await sw('Crédit client');
  expect(credit.disabled).toBe(true);
  await user.click(credit);
  expect(service.setModule).not.toHaveBeenCalled();
});

test('a refused change puts the switch back and says why', async () => {
  const user = userEvent.setup();
  const service = fakeService({ setModule: async () => ({ ok: false, error: 'internal' }) });
  const shop = (await service.listShops()).data[0];
  child(ShopPanel, { shop, readOnly: false }, service);
  const credit = await sw('Crédit client');
  await user.click(credit);
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Crédit client n’a pas été modifié'));
  expect(credit.getAttribute('aria-checked')).toBe('false');
});

test('the sales history renders at most 60 rows and loads the next page at the end of the scroll', async () => {
  const service = fakeService();
  child(SalesHistory, {}, service);
  const list = await screen.findByRole('list', { name: 'Historique des ventes' });
  await waitFor(() => expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0));
  expect(within(list).getAllByRole('listitem').length).toBeLessThanOrEqual(60);

  const scroller = list.parentElement!;
  scroller.scrollTop = PAGE * 44 - 560;
  await fireEvent.scroll(scroller);

  await waitFor(() => expect(service.sales).toHaveBeenCalledWith('1', 200));
  const rows = within(list).getAllByRole('listitem');
  expect(rows.length).toBeLessThanOrEqual(60);
  expect(Number(rows[0].getAttribute('aria-posinset'))).toBeGreaterThan(100);
});

test('the users list loads the next page on demand', async () => {
  const user = userEvent.setup();
  child(UsersList, {}, fakeService());
  await screen.findByText('+221771234567');
  expect(screen.queryByText('Chargement…')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Charger plus' }));
  await screen.findByText('fatou@jaay.example');
  expect(screen.queryByRole('button', { name: 'Charger plus' })).toBeNull();
});

test('the sales and users tabs show their views', async () => {
  const user = userEvent.setup();
  setup();
  await user.click(await screen.findByRole('tab', { name: 'Ventes' }));
  await screen.findByRole('list', { name: 'Historique des ventes' });
  await user.click(screen.getByRole('tab', { name: 'Utilisateurs' }));
  await screen.findByText('+221771234567');
});

test('a switch answered after choosing another shop changes the shop it was sent for, not the one on screen', async () => {
  const user = userEvent.setup();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const base = fakeService();
  setup('super_admin', { setModule: async (...args) => (await gate, base.setModule(...args)) });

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

test('useAdminService() without a provider throws a clear error', () => {
  const Orphan = defineComponent({ setup: () => (useAdminService(), () => h('p')) });
  expect(() => render(Orphan)).toThrow('no AdminService provided');
});

test('the shops table: sales over 7 days with a small unit, the separator in the body font, 0 muted', () => {
  const shops = [
    { id: 'a', name: 'A', sales7d: 56575262, modules: [] },
    { id: 'b', name: 'B', sales7d: 0, modules: [] },
  ];
  render(ShopsTable, { props: { shops } });
  expect(screen.getByRole('columnheader', { name: 'Ventes sur 7 jours' })).toBeTruthy();
  const cell = within(screen.getByRole('row', { name: /^A/ })).getAllByRole('cell').at(-1)!;
  expect(cell.textContent).toBe('56\u00a0575\u00a0262 FCFA');
  expect([...cell.querySelectorAll('.sep')].map((s) => s.textContent)).toEqual(['\u00a0', '\u00a0']);
  expect(cell.querySelector('small')?.textContent).toBe(' FCFA');
  const zero = within(screen.getByRole('row', { name: /^B/ })).getAllByRole('cell').at(-1)!;
  expect(zero.classList.contains('ja-zero')).toBe(true);
});

test('a click anywhere on a shop row selects it; its button keeps the keyboard', async () => {
  const user = userEvent.setup();
  const { emitted } = render(ShopsTable, { props: { shops: [{ id: 'a', name: 'A', sales7d: 1, modules: [] }] } });
  await user.click(within(screen.getByRole('row', { name: /^A/ })).getAllByRole('cell').at(-1)!);
  screen.getByRole('button', { name: 'A' }).focus();
  await user.keyboard('{Enter}');
  expect(emitted().select).toEqual([['a'], ['a']]);
});

test('an inactive module is said inactive, without a strikethrough', async () => {
  setup();
  const row = await screen.findByRole('row', { name: /Boutique Ndiaye/ });
  const credit = within(row).getByText('Crédit');
  expect(credit.getAttribute('data-active')).toBe('false');
  expect(credit.textContent).toBe('Crédit (inactif)');
});
