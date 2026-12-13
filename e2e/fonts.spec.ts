import { expect, test, type Page } from '@playwright/test';
import { signedIn, signup } from './session';

// The faces the host ships (apps/web-shell/nuxt.config.ts), as "family weight".
const SHIPPED = ['Fraunces 700', 'IBM Plex Mono 500', 'IBM Plex Sans 400', 'IBM Plex Sans 600'];
const FILE = /\/(fraunces-latin-700|ibm-plex-mono-latin-500|ibm-plex-sans-latin-400|ibm-plex-sans-latin-600)-normal\.[\w-]+\.woff2$/;

/** Records every font file the page requests. */
function watchFonts(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'font') urls.push(r.url());
  });
  return urls;
}

/** The (family, weight) pair asked by every element that holds text of its own. */
async function facesAsked(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const faces = new Set<string>();
    for (const el of document.body.querySelectorAll('*')) {
      if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(el.tagName)) continue;
      if (![...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())) continue;
      const style = getComputedStyle(el);
      faces.add(`${style.fontFamily.split(',')[0]!.replaceAll('"', '').trim()} ${style.fontWeight}`);
    }
    return [...faces].sort();
  });
}

async function expectShippedFaces(page: Page, urls: string[]): Promise<void> {
  const asked = await facesAsked(page);
  expect(asked.filter((face) => !SHIPPED.includes(face)), `faces not shipped, asked on ${page.url()}`).toEqual([]);
  expect(urls.filter((url) => !FILE.test(url)), `other font files, on ${page.url()}`).toEqual([]);
}

test('every text asks for a shipped face, and only those four files load', async ({ browser, request }) => {
  const session = await signup(request, `Boutique Polices ${Date.now()}`);

  for (const path of ['/', '/connexion']) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const urls = watchFonts(page);
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expectShippedFaces(page, urls);
    await context.close();
  }

  const context = await browser.newContext();
  await signedIn(context, session);
  const page = await context.newPage();
  const urls = watchFonts(page);
  await page.goto('/espace');
  // The remote is in: KPI amounts and an offer price (both with a small unit) are on screen.
  await expect(page.getByRole('button', { name: 'Acheter Crédit client' })).toBeVisible();
  await expect(page.locator('.jm-kpi .num small')).toBeVisible();
  await expectShippedFaces(page, urls);
  await context.close();
});
