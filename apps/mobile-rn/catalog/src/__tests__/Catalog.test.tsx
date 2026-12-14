import { getDefaultNormalizer, render, screen, userEvent, within } from '@testing-library/react-native';
import { Catalog } from '../Catalog';
import { color, family, fontSize, radiusDerived } from '../theme';
import type { CatalogService, Product } from '../catalog-service';
import productJson from '../../../../../packages/contract/fixtures/Product.json';

// The contract's example: Riz parfumé 5 kg, 4 500 FCFA, 3 in stock, alert at 5.
const rice = productJson as Product;
const oil: Product = { id: 'a1f0c2d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d', name: 'Huile 1 L', priceFcfa: 1500, stock: 24, alertAt: 6 };
const soap: Product = { id: 'b2e1d3c5-6f70-4b8c-9dae-1f2a3b4c5d6e', name: 'Savon', priceFcfa: 350, stock: 0, alertAt: 0 };
const EXACT_SPACES = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) };

/** A fake service injected by hand (ADR 0011): the screen never sees the API client. */
function fakeService(role: 'manager' | 'cashier', products: Product[] = [oil, rice, soap]) {
  return {
    products: jest.fn(async () => ({ ok: true as const, data: products })),
    canAdjust: jest.fn(async () => ({ ok: true as const, data: role === 'manager' })),
    adjust: jest.fn(async (id: string, delta: number) => {
      const before = products.find((p) => p.id === id)!;
      return { ok: true as const, data: { ...before, stock: before.stock + delta } };
    }),
  } satisfies CatalogService;
}

function row(name: string) {
  return within(screen.getByTestId(`product ${name}`));
}

test('lists the products with their price and stock', async () => {
  await render(<Catalog service={fakeService('cashier')} />);
  expect(await screen.findByRole('header', { name: 'Catalogue & stock' })).toBeOnTheScreen();
  expect(screen.getByText('3 produits')).toBeOnTheScreen();
  expect(row('Riz parfumé 5 kg').getByText(/^4 500 FCFA$/, EXACT_SPACES)).toBeOnTheScreen();
  expect(row('Riz parfumé 5 kg').getByText('3')).toBeOnTheScreen();
  expect(row('Huile 1 L').getByText('24')).toBeOnTheScreen();
});

test('a product at or below its threshold is flagged, and the alerts are counted', async () => {
  await render(<Catalog service={fakeService('cashier')} />);
  await screen.findByText('3 produits');
  // Riz: 3 ≤ 5, Savon: 0 ≤ 0. Huile: 24 > 6.
  expect(screen.getByText('2 alertes')).toBeOnTheScreen();
  expect(row('Riz parfumé 5 kg').getByText('Stock bas')).toBeOnTheScreen();
  expect(row('Savon').getByText('Stock bas')).toBeOnTheScreen();
  expect(row('Huile 1 L').queryByText('Stock bas')).toBeNull();
});

test('no alert: « À jour »', async () => {
  await render(<Catalog service={fakeService('cashier', [oil])} />);
  expect(await screen.findByText('À jour')).toBeOnTheScreen();
});

test('the manager adjusts the stock one unit at a time', async () => {
  const service = fakeService('manager');
  await render(<Catalog service={service} />);
  await screen.findByText('3 produits');
  const user = userEvent.setup();

  await user.press(screen.getByRole('button', { name: 'Stock de Riz parfumé 5 kg : ajouter 1' }));
  expect(service.adjust).toHaveBeenLastCalledWith(rice.id, 1);
  expect(await row('Riz parfumé 5 kg').findByText('4')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Stock de Huile 1 L : retirer 1' }));
  expect(service.adjust).toHaveBeenLastCalledWith(oil.id, -1);
  expect(await row('Huile 1 L').findByText('23')).toBeOnTheScreen();
});

test('the stock never goes below zero from the app', async () => {
  await render(<Catalog service={fakeService('manager')} />);
  await screen.findByText('3 produits');
  expect(screen.getByRole('button', { name: 'Stock de Savon : retirer 1' })).toBeDisabled();
});

test('the cashier reads the catalog but cannot change the stock', async () => {
  const service = fakeService('cashier');
  await render(<Catalog service={service} />);
  await screen.findByText('3 produits');
  expect(screen.queryByRole('button', { name: /^Stock de / })).toBeNull();
  expect(screen.getByText('Lecture seule : seul le gérant modifie le stock.')).toBeOnTheScreen();
  expect(service.adjust).not.toHaveBeenCalled();
});

test('a failed adjustment keeps the stock on screen and offers « Réessayer » with the same change', async () => {
  const service = fakeService('manager');
  service.adjust.mockResolvedValueOnce({ ok: false, error: 'network' } as never);
  await render(<Catalog service={service} />);
  await screen.findByText('3 produits');
  const user = userEvent.setup();

  await user.press(screen.getByRole('button', { name: 'Stock de Riz parfumé 5 kg : ajouter 1' }));
  expect(await screen.findByText('Stock non modifié : pas de connexion.')).toBeOnTheScreen();
  expect(row('Riz parfumé 5 kg').getByText('3')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(service.adjust).toHaveBeenCalledTimes(2);
  expect(service.adjust).toHaveBeenLastCalledWith(rice.id, 1);
  expect(await row('Riz parfumé 5 kg').findByText('4')).toBeOnTheScreen();
  expect(screen.queryByText('Stock non modifié : pas de connexion.')).toBeNull();
});

test('an unreachable API says so and retries', async () => {
  const service = fakeService('cashier');
  service.products.mockResolvedValueOnce({ ok: false, error: 'network' } as never);
  await render(<Catalog service={service} />);
  expect(await screen.findByText('Impossible de joindre Jaay')).toBeOnTheScreen();
  expect(screen.getByText('Vérifiez votre connexion, puis réessayez.')).toBeOnTheScreen();

  await userEvent.setup().press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByText('3 produits')).toBeOnTheScreen();
});

test('an empty catalog', async () => {
  await render(<Catalog service={fakeService('manager', [])} />);
  expect(await screen.findByText('Aucun produit')).toBeOnTheScreen();
});

// Nested radii (docs/design/tokens.md): a row is a capsule around its 44 pt steppers, s3 inside.
test('rows and the error toast are capsule rows; « À jour » is neutral', async () => {
  const service = fakeService('manager', [oil]);
  service.adjust.mockResolvedValueOnce({ ok: false, error: 'network' } as never);
  await render(<Catalog service={service} />);
  expect(await screen.findByText('À jour')).toHaveStyle({ backgroundColor: color.chip, color: color.muted });
  expect(screen.getByTestId('product Huile 1 L')).toHaveStyle({ borderRadius: radiusDerived.capsuleRow });
  await userEvent.setup().press(screen.getByRole('button', { name: 'Stock de Huile 1 L : ajouter 1' }));
  expect(await screen.findByTestId('adjust-failure')).toHaveStyle({ borderRadius: radiusDerived.capsuleRow });
});

test('a price reads as one amount: mono digits, separator and a small « FCFA » in the body font', async () => {
  await render(<Catalog service={fakeService('cashier', [rice])} />);
  await screen.findByText('1 produit');
  const exact = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };
  expect(row('Riz parfumé 5 kg').getByText('\u00a0', exact)).toHaveStyle({ fontFamily: family.body });
  expect(row('Riz parfumé 5 kg').getByText('FCFA')).toHaveStyle({ fontFamily: family.body, fontSize: fontSize.tXs });
});

test('while loading, skeleton rows breathe in place of the list', async () => {
  const service = fakeService('cashier');
  service.products.mockReturnValueOnce(new Promise(() => {}) as never);
  await render(<Catalog service={service} />);
  expect(screen.getByTestId('catalog-loading')).toHaveProp('accessibilityState', { busy: true });
  expect(screen.getByLabelText('Chargement des produits')).toBeOnTheScreen();
});
