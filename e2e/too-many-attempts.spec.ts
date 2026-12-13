import { expect, test, type Page } from '@playwright/test';

const SIGNIN_NOTICE = 'Trop de tentatives de connexion. Par sécurité, la connexion est suspendue un moment, même avec le bon mot de passe. Réessayez un peu plus tard.';
const SIGNUP_NOTICE = 'Trop d’inscriptions depuis ce réseau. Réessayez un peu plus tard, ou passez sur un autre réseau (Wi-Fi ou données mobiles).';

/** A 429 is a wait, not a mistake: a notice in the status region, no field marked invalid, no error. */
async function expectNotice(page: Page, form: string, text: string) {
  const status = page.getByRole('form', { name: form }).getByRole('status');
  await expect(status).toHaveText(text);
  await expect(status.locator('.form-notice')).toBeVisible();
  await expect(page.locator('.form-error')).toHaveCount(0);
  for (const field of await page.locator('.field').all()) await expect(field).not.toHaveAttribute('aria-invalid', 'true');
}

test('sign-in: after too many wrong passwords, a notice asks to wait; a wrong password is still an error', async ({ page, request }) => {
  const login = `e2e-locked-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@jaay.example`;
  await page.goto('/connexion');
  const status = page.getByRole('form', { name: 'Jaay' }).getByRole('status');
  await expect(status).toBeAttached();
  await expect(status).toHaveText('');

  await page.getByLabel('Téléphone ou e-mail').fill(login);
  await page.getByLabel('Mot de passe').fill('wrong-password');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('alert')).toHaveText('Téléphone, e-mail ou mot de passe incorrect.');
  await expect(page.locator('.form-error')).toBeVisible();
  await expect(page.getByLabel('Mot de passe')).toHaveAttribute('aria-invalid', 'true');
  await expect(status).toHaveText('');

  // The API blocks an account after 10 failed attempts within its window (LIMITS.login).
  for (let i = 1; i < 10; i++) {
    const res = await request.post('http://localhost:3000/auth/login', { data: { login, password: 'wrong-password' } });
    expect(res.status()).toBe(401);
  }
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expectNotice(page, 'Jaay', SIGNIN_NOTICE);
});

test('sign-up: a 429 from this network shows a notice, not an error', async ({ page }) => {
  // Signups are limited per address on Vercel only, so the 429 is played here.
  await page.route('http://localhost:3000/auth/signup', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({
          status: 429,
          headers: { 'access-control-allow-origin': 'http://localhost:3001' },
          json: { error: { code: 'too_many_attempts', message: 'Too many attempts, try again later' } },
        })
      : route.continue());
  await page.goto('/');
  const status = page.getByRole('form', { name: 'Créer mon commerce' }).getByRole('status');
  await expect(status).toBeAttached();
  await expect(status).toHaveText('');

  await page.getByLabel('Nom du commerce').fill('Boutique E2E');
  await page.getByLabel('Téléphone ou e-mail').fill(`e2e-${Date.now()}@jaay.example`);
  await page.getByLabel('Mot de passe').fill('pikine-2026');
  await page.getByRole('button', { name: 'Créer mon commerce' }).last().click();
  await expectNotice(page, 'Créer mon commerce', SIGNUP_NOTICE);
});
