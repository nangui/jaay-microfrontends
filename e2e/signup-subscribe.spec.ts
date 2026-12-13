import { expect, test } from '@playwright/test';
import { watchCsp } from './csp';
import { subscriptionActive } from './polar-event';

test('signup, buy Crédit client, Polar confirms: the tile arrives without a reload', async ({ page }) => {
  const violations = await watchCsp(page);
  await page.goto('/');
  await page.getByLabel('Nom du commerce').fill('Boutique E2E');
  await page.getByLabel('Téléphone ou e-mail').fill(`e2e-${Date.now()}@jaay.example`);
  await page.getByLabel('Mot de passe').fill('pikine-2026');
  await page.getByRole('button', { name: 'Créer mon commerce' }).last().click();

  await expect(page).toHaveURL(/\/espace$/);
  const order = page.getByRole('list', { name: 'Ordre des modules dans l’app' });
  const phone = page.getByRole('list', { name: 'Modules sur le téléphone' });
  await expect(order.getByRole('listitem')).toHaveCount(2);

  // The fake Polar sends the buyer straight back with ?checkout=pending.
  await page.getByRole('button', { name: 'Acheter Crédit client' }).click();
  await expect(page.getByText('Paiement reçu, activation…')).toBeVisible();
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));

  const shopId = await page.evaluate(() => JSON.parse(localStorage.getItem('jaay.session')!).user.shopId as string);
  expect(await subscriptionActive(shopId)).toBeLessThan(300);

  await expect(order.getByText('Crédit client')).toBeVisible();
  await expect(phone.getByText('Crédit client')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Crédit client est actif' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1);
  // The shop remote, the API and the live socket all load under the host's policy
  expect(await violations()).toEqual([]);
});
