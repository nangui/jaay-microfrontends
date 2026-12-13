import { expect, test, type Page } from '@playwright/test';
import { signedIn, signup } from './session';

const VUE_FILE = /\/vue\.[\w-]+\.js$/;

/**
 * Records every Vue file the page requests and every console message. A module instance is
 * keyed by its URL: one Vue URL for the whole page means the host and the remote share one Vue.
 */
function watchVue(page: Page) {
  const vueRequests: string[] = [];
  const consoleMessages: string[] = [];
  page.on('request', (r) => {
    if (VUE_FILE.test(new URL(r.url()).pathname)) vueRequests.push(r.url());
  });
  page.on('console', (m) => consoleMessages.push(m.text()));
  return { vueRequests, consoleMessages };
}

async function expectOneVue(page: Page, { vueRequests, consoleMessages }: ReturnType<typeof watchVue>) {
  expect(vueRequests).toHaveLength(1);
  const [vueUrl] = vueRequests;
  const shared = await page.evaluate(async (url) => {
    const bare = 'vue';
    // The host's "vue" and the one fetched file are the same module namespace.
    const sameModule = (await import(/* @vite-ignore */ bare)) === (await import(/* @vite-ignore */ url));
    // Every import map rule for "vue", top level or scoped to a remote.
    const targets = [...document.querySelectorAll('script[type="importmap"]')].flatMap((s) => {
      const map = JSON.parse(s.textContent || '{}') as { imports?: Record<string, string>; scopes?: Record<string, Record<string, string>> };
      return [map.imports ?? {}, ...Object.values(map.scopes ?? {})].filter((m) => 'vue' in m).map((m) => new URL(m.vue, location.href).href);
    });
    return { sameModule, targets };
  }, vueUrl);
  expect(shared.sameModule).toBe(true);
  // Declared once, by the host
  expect(shared.targets).toEqual([vueUrl]);
  expect(consoleMessages.filter((m) => m.includes("import map rule for specifier 'vue'"))).toEqual([]);
}

test('the shop space: the host and the shop remote load one Vue, declared once', async ({ browser, request }) => {
  const context = await browser.newContext();
  await signedIn(context, await signup(request, `Boutique Vue ${Date.now()}`));
  const page = await context.newPage();
  const watched = watchVue(page);
  await page.goto('/espace');
  await expect(page.getByRole('list', { name: 'Ordre des modules dans l’app' }).getByRole('listitem').first()).toBeVisible();
  await expectOneVue(page, watched);
  await context.close();
});

test('the back-office: the host and the admin remote load one Vue, declared once', async ({ page }) => {
  const watched = watchVue(page);
  await page.goto('/connexion');
  await page.getByLabel('Téléphone ou e-mail').fill('admin@jaay.example');
  await page.getByLabel('Mot de passe').fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('switch').first()).toBeVisible();
  await expectOneVue(page, watched);
});
