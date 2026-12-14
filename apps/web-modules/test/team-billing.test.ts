import { render, screen, waitFor } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import ModulesView from '../src/ModulesView.vue';
import { fakeRealtime, fakeServices, mod, session } from './fixtures.js';

afterEach(() => document.body.replaceChildren());

function setup(overrides: Parameters<typeof fakeServices>[0] = {}) {
  const services = fakeServices(overrides);
  const navigate = vi.fn();
  render(ModulesView, { props: { realtime: fakeRealtime(), session: session(), navigate }, global: { provide: services.provide } });
  return { ...services, navigate };
}

test('the Team tab lists the users and adds a cashier', async () => {
  const user = userEvent.setup();
  const { team } = setup();

  await user.click(await screen.findByRole('tab', { name: 'Équipe' }));
  await screen.findByText('+221771234567');
  await user.type(screen.getByLabelText('Téléphone ou e-mail'), 'fatou@jaay.example');
  await user.type(screen.getByLabelText('Mot de passe'), 'pikine-2026');
  await user.click(screen.getByRole('button', { name: 'Ajouter le compte caisse' }));

  await screen.findByText('fatou@jaay.example');
  expect(team.addCashier).toHaveBeenCalledWith({ login: 'fatou@jaay.example', password: 'pikine-2026' });
});

test('a login already used is explained, not lost', async () => {
  const user = userEvent.setup();
  setup({ team: { addCashier: async () => ({ ok: false, error: 'login_taken' }) } });
  await user.click(await screen.findByRole('tab', { name: 'Équipe' }));
  await user.type(screen.getByLabelText('Téléphone ou e-mail'), '77 123 45 67');
  await user.type(screen.getByLabelText('Mot de passe'), 'pikine-2026');
  await user.click(screen.getByRole('button', { name: 'Ajouter le compte caisse' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Ce téléphone ou cet e-mail a déjà un compte.'));
  expect(screen.getByLabelText<HTMLInputElement>('Téléphone ou e-mail').value).toBe('77 123 45 67');
});

test('the Billing tab opens the Polar portal', async () => {
  const user = userEvent.setup();
  const { navigate } = setup();
  await user.click(await screen.findByRole('tab', { name: 'Facturation' }));
  await user.click(screen.getByRole('button', { name: 'Ouvrir le portail Polar' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://sandbox.polar.sh/portal/xyz'));
});

test('a shop that never bought is told so and sent to the modules, not asked to retry', async () => {
  const user = userEvent.setup();
  const { navigate } = setup({ billing: { portal: async () => ({ ok: false, error: 'no_billing' }) } });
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

test('a subscription line is in the body font: in mono its spaces are a full digit wide', async () => {
  const user = userEvent.setup();
  setup({ modules: { list: async () => ({ ok: true, data: [mod('till', true, 1), mod('catalog', true, 2), mod('credit', true, 3)] }) } });
  await user.click(await screen.findByRole('tab', { name: 'Facturation' }));
  const line = (await screen.findByText('Crédit client')).nextElementSibling!;
  expect(line.textContent).toBe('5\u00a0000 FCFA / mois · 7,62\u00a0€ prélevés');
  // As the offer card's « Prélevé par Polar : 7,62 € / mois. »
  expect(line.closest('.num')).toBeNull();
  expect(line.querySelector('.num')).toBeNull();
});
