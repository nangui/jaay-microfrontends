import { expect, test } from '@playwright/test';
import { watchCsp } from './csp';
import { signedIn, signup } from './session';

test('the super-admin turns a module off: the shop sees it go live, another shop does not change', async ({ browser, request }) => {
  const shopA = await signup(request, `Boutique Arrêt ${Date.now()}`);
  const shopB = await signup(request, `Boutique Témoin ${Date.now()}`);

  const open = async (session: typeof shopA) => {
    const context = await browser.newContext();
    await signedIn(context, session);
    const page = await context.newPage();
    await page.goto('/espace');
    await expect(page.getByText('En direct', { exact: true })).toBeVisible();
    return page.getByRole('list', { name: 'Ordre des modules dans l’app' });
  };
  const listA = await open(shopA);
  const listB = await open(shopB);
  await expect(listA.getByText('Catalogue & stock')).toBeVisible();

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  const adminViolations = await watchCsp(admin);
  await admin.goto('/connexion');
  await admin.getByLabel('Téléphone ou e-mail').fill('admin@jaay.example');
  await admin.getByLabel('Mot de passe').fill(process.env.E2E_ADMIN_PASSWORD!);
  await admin.getByRole('button', { name: 'Se connecter' }).click();
  await admin.getByRole('button', { name: shopA.user.shopName! }).click();
  await expect(admin.getByRole('heading', { name: shopA.user.shopName! })).toBeVisible();
  await admin.getByRole('switch', { name: 'Catalogue & stock' }).click();
  await expect(admin.getByText(`Catalogue & stock désactivé pour ${shopA.user.shopName}.`)).toBeVisible();
  expect(await adminViolations()).toEqual([]);

  await expect(listA.getByText('Catalogue & stock')).toHaveCount(0);
  await expect(listB.getByText('Catalogue & stock')).toBeVisible();
});

test('the sales table keeps its column headers in the card, above their columns, on desktop and phone', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Téléphone ou e-mail').fill('demo@jaay.example');
  await page.getByLabel('Mot de passe').fill(process.env.E2E_DEMO_PASSWORD!);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByRole('tab', { name: 'Ventes' }).click();

  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Historique des ventes' }) });
  const firstRow = card.getByRole('list', { name: 'Historique des ventes' }).getByRole('listitem').first();
  await expect(firstRow).toBeVisible();
  const header = (name: string) => card.locator('.ja-cols').getByText(name, { exact: true });
  const cell = (n: number) => firstRow.locator(':scope > span').nth(n);

  // Date: left-aligned column; Commerce: left-aligned; Montant: right-aligned.
  for (const [width, columns] of [[1190, [['Date', 0, 'left'], ['Commerce', 1, 'left'], ['Montant', 2, 'right']]], [390, [['Commerce', 1, 'left'], ['Montant', 2, 'right']]]] as const) {
    await page.setViewportSize({ width, height: 900 });
    const box = (await card.boundingBox())!;
    for (const [name, n, side] of columns) {
      const h = (await header(name).boundingBox())!;
      const c = (await cell(n).boundingBox())!;
      expect(h.x, `${name} at ${width}px starts in the card`).toBeGreaterThanOrEqual(box.x);
      expect(h.x + h.width, `${name} at ${width}px ends in the card`).toBeLessThanOrEqual(box.x + box.width);
      expect(h.y, `${name} at ${width}px is in the card`).toBeGreaterThanOrEqual(box.y);
      expect(h.y + h.height, `${name} at ${width}px is above its column`).toBeLessThanOrEqual(c.y);
      const edge = side === 'left' ? [h.x, c.x] : [h.x + h.width, c.x + c.width];
      expect(Math.abs(edge[0] - edge[1]), `${name} at ${width}px lines up with its column`).toBeLessThanOrEqual(2);
    }
  }
});
