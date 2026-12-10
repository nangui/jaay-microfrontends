// Spike check: the remote component renders in the host, and Vue is fetched once.
import { chromium, firefox, webkit } from '@playwright/test';

for (const type of [chromium, firefox, webkit]) {
  const browser = await type.launch({ headless: false });
  const page = await browser.newPage();
  const vueRequests = [];
  const errors = [];
  page.on('request', (r) => { if (/vue\.[\w-]+\.js$/.test(r.url())) vueRequests.push(r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:4200/', { waitUntil: 'networkidle' });
  const tile = page.locator('.credit-tile');
  let ok = false;
  try {
    await tile.click({ timeout: 5000 });
    ok = (await tile.textContent()).includes('clics : 1');
  } catch {}
  console.log(type.name(), { rendersAndReacts: ok, vueRequests, errors: errors.slice(0, 3), text: (await page.locator('main').textContent()).slice(0, 200) });
  await browser.close();
}
