import { test, expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const url = pathToFileURL(resolve('docs/design/maquettes.html')).href;

const screens = [
  'mobile-login', 'mobile-home-before', 'mobile-home-after', 'mobile-home-shop-b', 'mobile-till',
  'mobile-pick-customer', 'mobile-credit', 'mobile-credit-empty', 'mobile-module-loading',
  'mobile-module-removed', 'mobile-till-error', 'web-public', 'web-shop', 'web-admin',
];

test.beforeEach(async ({ page }) => {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
});

test('loads without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  expect(errors).toEqual([]);
});

test('shows every screen of the mockups', async ({ page }) => {
  for (const id of screens) await expect(page.locator(`[data-screen="${id}"]`)).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jaay');
});

test('flagship demo: credit button only in the till', async ({ page }) => {
  await expect(page.locator('[data-screen="mobile-till"]').getByRole('button', { name: 'Mettre sur le carnet' })).toBeVisible();
  await expect(page.locator('[data-screen="mobile-home-shop-b"]').getByText('Crédit client')).toHaveCount(0);
});

// In IBM Plex Mono a space is a full digit wide: « 184 500 » would read as two numbers. Every
// space of a mono text is drawn in the body font (.sep), as in the apps.
test('mono amounts draw their spaces in the body font', async ({ page }) => {
  const wide = await page.evaluate(() => {
    const found: string[] = [];
    const walk = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      const text = n.textContent!;
      if (text.trim() && /\s/.test(text) && getComputedStyle(el).fontFamily.includes('Mono')) found.push(text);
    }
    return found;
  });
  expect(wide).toEqual([]);
});

test('matches the reference screenshot', async ({ page }) => {
  await expect(page).toHaveScreenshot('maquettes.png', { fullPage: true });
});

for (const id of ['mobile-home-after', 'mobile-till', 'web-shop']) {
  test(`demo screen ${id} matches its reference`, async ({ page }) => {
    await expect(page.locator(`[data-screen="${id}"]`)).toHaveScreenshot(`${id}.png`);
  });
}

test('manager reorders modules, super-admin only sees the preview', async ({ page }) => {
  const shop = page.locator('[data-screen="web-shop"]');
  const admin = page.locator('[data-screen="web-admin"]');
  await expect(shop.locator('[data-preview]')).toHaveCount(1);
  await expect(admin.locator('[data-preview]')).toHaveCount(1);
  await expect(shop.getByRole('button', { name: /^(Monter|Descendre) / })).toHaveCount(6);
  await expect(admin.getByRole('button', { name: /^(Monter|Descendre) / })).toHaveCount(0);
});
