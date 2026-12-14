import createClient from 'openapi-fetch';
import type { paths } from '../../../host/src/api/schema';
import { createCatalogService } from '../catalog-service';
import productJson from '../../../../../packages/contract/fixtures/Product.json';
import sessionJson from '../../../../../packages/contract/fixtures/Session.json';

/** The host's client is openapi-fetch typed by the contract; this one answers from a table of routes. */
function fakeApi(answers: Record<string, { status: number; body?: unknown }>) {
  const requests: Request[] = [];
  const fetch = jest.fn(async (request: Request) => {
    requests.push(request.clone());
    const key = `${request.method} ${new URL(request.url).pathname}`;
    const answer = answers[key];
    if (!answer) throw new TypeError('Network request failed');
    return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
  });
  return { api: createClient<paths>({ baseUrl: 'https://api.test', fetch }), requests };
}

const user = sessionJson.user;

test('lists the products', async () => {
  const { api } = fakeApi({ 'GET /catalog/products': { status: 200, body: { products: [productJson] } } });
  expect(await createCatalogService(api).products()).toEqual({ ok: true, data: [productJson] });
});

test('only a manager may adjust the stock', async () => {
  for (const [role, expected] of [['manager', true], ['cashier', false], ['demo', false]] as const) {
    const { api } = fakeApi({ 'GET /me': { status: 200, body: { ...user, role } } });
    expect(await createCatalogService(api).canAdjust()).toEqual({ ok: true, data: expected });
  }
});

test('an adjustment sends the change, never the new stock: a sale at the same time is not lost', async () => {
  const { api, requests } = fakeApi({ [`PATCH /catalog/products/${productJson.id}`]: { status: 200, body: { ...productJson, stock: 4 } } });
  expect(await createCatalogService(api).adjust(productJson.id, 1)).toEqual({ ok: true, data: { ...productJson, stock: 4 } });
  expect(await requests[0].json()).toEqual({ stockDelta: 1 });
});

test('errors are contract codes, or network', async () => {
  const { api } = fakeApi({ 'GET /catalog/products': { status: 403, body: { error: { code: 'module_inactive', message: 'off' } } } });
  const service = createCatalogService(api);
  expect(await service.products()).toEqual({ ok: false, error: 'module_inactive' });
  expect(await service.adjust(productJson.id, 1)).toEqual({ ok: false, error: 'network' });
});
