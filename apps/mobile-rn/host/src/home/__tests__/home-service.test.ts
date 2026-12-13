import { createApiClient } from '../../api/client';
import { createHomeService } from '../home-service';
import { fakeFetch, shopModules, tillDay } from '../../testing/fixtures';

function serviceAnswering(fetch: (request: Request) => Promise<Response>) {
  return createHomeService(createApiClient({ baseUrl: 'https://api.jaay.test', fetch }));
}

test("gives the shop's modules from GET /shops/me/modules, as the API sends them", async () => {
  const modules = shopModules({ catalog: false });
  const fetch = fakeFetch(200, { modules });
  expect(await serviceAnswering(fetch).modules()).toEqual({ ok: true, data: modules });
  const request = fetch.mock.calls[0]![0];
  expect(request.method).toBe('GET');
  expect(request.url).toBe('https://api.jaay.test/shops/me/modules');
});

test("gives today's sales from GET /till/today", async () => {
  const fetch = fakeFetch(200, tillDay);
  expect(await serviceAnswering(fetch).tillToday()).toEqual({ ok: true, data: tillDay });
  expect(fetch.mock.calls[0]![0].url).toBe('https://api.jaay.test/till/today');
});

test('a till that is not active is module_inactive', async () => {
  const result = await serviceAnswering(fakeFetch(403, { error: { code: 'module_inactive', message: 'Module inactive' } })).tillToday();
  expect(result).toEqual({ ok: false, error: 'module_inactive' });
});

test('gives the number of products to restock from GET /catalog/alerts', async () => {
  const fetch = fakeFetch(200, { count: 3 });
  expect(await serviceAnswering(fetch).catalogAlerts()).toEqual({ ok: true, data: 3 });
  expect(fetch.mock.calls[0]![0].url).toBe('https://api.jaay.test/catalog/alerts');
});
