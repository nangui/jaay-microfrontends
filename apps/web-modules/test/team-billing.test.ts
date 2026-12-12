import { render, screen, waitFor } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import ModulesPage from '../src/modules-page.js';
import { fakeApi, fakeRealtime, session } from './fixtures.js';

afterEach(() => document.body.replaceChildren());

test('the Team tab lists the users and adds a cashier', async () => {
  const user = userEvent.setup();
  const created = { id: 'u2', role: 'cashier', shopId: session().user.shopId, shopName: 'Boutique Ndiaye', login: 'fatou@jaay.example' };
  const { api, calls } = fakeApi({ 'POST /shops/me/users': () => [201, created] });
  render(ModulesPage, { props: { api, realtime: fakeRealtime(), session: session(), navigate: vi.fn() } });

  await user.click(await screen.findByRole('tab', { name: 'Équipe' }));
  await screen.findByText('+221771234567');
  await user.type(screen.getByLabelText('Téléphone ou e-mail'), 'fatou@jaay.example');
  await user.type(screen.getByLabelText('Mot de passe'), 'pikine-2026');
  await user.click(screen.getByRole('button', { name: 'Ajouter le compte caisse' }));

  await screen.findByText('fatou@jaay.example');
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ login: 'fatou@jaay.example', password: 'pikine-2026' });
});

test('a login already used is explained, not lost', async () => {
  const user = userEvent.setup();
  const { api } = fakeApi({ 'POST /shops/me/users': () => [409, { error: { code: 'login_taken', message: 'x' } }] });
  render(ModulesPage, { props: { api, realtime: fakeRealtime(), session: session(), navigate: vi.fn() } });
  await user.click(await screen.findByRole('tab', { name: 'Équipe' }));
  await user.type(screen.getByLabelText('Téléphone ou e-mail'), '77 123 45 67');
  await user.type(screen.getByLabelText('Mot de passe'), 'pikine-2026');
  await user.click(screen.getByRole('button', { name: 'Ajouter le compte caisse' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Ce téléphone ou cet e-mail a déjà un compte.'));
  expect(screen.getByLabelText<HTMLInputElement>('Téléphone ou e-mail').value).toBe('77 123 45 67');
});

test('the Billing tab opens the Polar portal', async () => {
  const user = userEvent.setup();
  const navigate = vi.fn();
  const { api } = fakeApi({ 'POST /shops/me/billing/portal': () => [200, { url: 'https://sandbox.polar.sh/portal/xyz' }] });
  render(ModulesPage, { props: { api, realtime: fakeRealtime(), session: session(), navigate } });
  await user.click(await screen.findByRole('tab', { name: 'Facturation' }));
  await user.click(screen.getByRole('button', { name: 'Ouvrir le portail Polar' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://sandbox.polar.sh/portal/xyz'));
});

test('a shop that never bought is told so and sent to the modules, not asked to retry', async () => {
  const user = userEvent.setup();
  const navigate = vi.fn();
  const { api } = fakeApi({ 'POST /shops/me/billing/portal': () => [404, { error: { code: 'no_billing', message: 'x' } }] });
  render(ModulesPage, { props: { api, realtime: fakeRealtime(), session: session(), navigate } });
  await user.click(await screen.findByRole('tab', { name: 'Facturation' }));
  await user.click(screen.getByRole('button', { name: 'Ouvrir le portail Polar' }));

  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Aucune facture pour l’instant. Le portail Polar sera disponible après votre premier achat.')
  );
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ouvrir le portail Polar' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Voir les modules' }));
  expect(screen.getByRole('tab', { name: 'Modules' }).getAttribute('aria-selected')).toBe('true');
  expect(navigate).not.toHaveBeenCalled();
});
