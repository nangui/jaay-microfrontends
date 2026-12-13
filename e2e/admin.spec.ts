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
