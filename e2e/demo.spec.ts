import { expect, test } from '@playwright/test';
import { login } from './session';

test('the demo account sees the back-office read-only, and the API refuses its writes', async ({ page, request }) => {
  await page.goto('/connexion');
  await page.getByLabel('Téléphone ou e-mail').fill('demo@jaay.example');
  await page.getByLabel('Mot de passe').fill(process.env.E2E_DEMO_PASSWORD!);
  await page.getByRole('button', { name: 'Se connecter' }).click();

  await expect(page.getByText('Compte démo : lecture seule. Les interrupteurs sont désactivés.')).toBeVisible();
  const switches = page.getByRole('switch');
  await expect(switches.first()).toBeVisible();
  for (const s of await switches.all()) await expect(s).toBeDisabled();

  // The UI is not the gate: a direct call is refused too.
  const demo = await login(request, 'demo@jaay.example', process.env.E2E_DEMO_PASSWORD!);
  const shops = await (await request.get('http://localhost:3000/admin/shops', { headers: { authorization: `Bearer ${demo.token}` } })).json();
  const res = await request.patch(`http://localhost:3000/admin/shops/${shops.shops[0].id}/modules/credit`, {
    headers: { authorization: `Bearer ${demo.token}` },
    data: { active: true },
  });
  expect(res.status()).toBe(403);
  expect((await res.json()).error.code).toBe('read_only');
});
