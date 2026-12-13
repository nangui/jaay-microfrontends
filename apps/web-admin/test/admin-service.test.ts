import { expect, test } from 'vitest';
import { createAdminService } from '../src/services/admin.js';
import { fakeApi, mod, NDIAYE, PAGE } from './fixtures.js';

const offline = () => { throw new TypeError('Failed to fetch'); };
const refused = (code: string, status = 500) => () => [status, { error: { code, message: 'x' } }] as [number, unknown];

test('listShops gives the shops', async () => {
  const { api } = fakeApi();
  const result = await createAdminService(api).listShops();
  expect(result.ok && result.data.map((s) => s.name)).toEqual(['Boutique Ndiaye', 'Épicerie Sarr']);
});

test('listShops gives the API error code, or network when the request fails', async () => {
  expect(await createAdminService(fakeApi({ 'GET /admin/shops': refused('forbidden', 403) }).api).listShops())
    .toEqual({ ok: false, error: 'forbidden' });
  expect(await createAdminService(fakeApi({ 'GET /admin/shops': offline }).api).listShops()).toEqual({ ok: false, error: 'network' });
});

test('shopModules gives one shop’s modules, or the error', async () => {
  const path = `GET /admin/shops/${NDIAYE}/modules`;
  const result = await createAdminService(fakeApi().api).shopModules(NDIAYE);
  expect(result.ok && result.data.map((m) => m.key)).toEqual(['till', 'catalog', 'credit']);
  expect(await createAdminService(fakeApi({ [path]: refused('not_found', 404) }).api).shopModules(NDIAYE))
    .toEqual({ ok: false, error: 'not_found' });
  expect(await createAdminService(fakeApi({ [path]: offline }).api).shopModules(NDIAYE)).toEqual({ ok: false, error: 'network' });
});

test('setModule sends PATCH with the new state and gives the module back', async () => {
  const { api, calls } = fakeApi();
  expect(await createAdminService(api).setModule(NDIAYE, 'credit', true)).toEqual({ ok: true, data: mod('credit', true, 3) });
  expect(calls).toEqual([{ method: 'PATCH', path: `/admin/shops/${NDIAYE}/modules/credit`, query: '', body: { active: true } }]);
});

test('setModule gives the error code, internal for a body without one, or network', async () => {
  const path = `PATCH /admin/shops/${NDIAYE}/modules/credit`;
  expect(await createAdminService(fakeApi({ [path]: refused('read_only', 403) }).api).setModule(NDIAYE, 'credit', true))
    .toEqual({ ok: false, error: 'read_only' });
  expect(await createAdminService(fakeApi({ [path]: () => [502, 'Bad gateway'] }).api).setModule(NDIAYE, 'credit', true))
    .toEqual({ ok: false, error: 'internal' });
  expect(await createAdminService(fakeApi({ [path]: offline }).api).setModule(NDIAYE, 'credit', true))
    .toEqual({ ok: false, error: 'network' });
});

test('sales sends the limit, and the cursor after the first page', async () => {
  const { api, calls } = fakeApi();
  const service = createAdminService(api);
  const first = await service.sales(null, PAGE);
  expect(first.ok && [first.data.items.length, first.data.nextCursor]).toEqual([PAGE, '1']);
  await service.sales('1', PAGE);
  expect(calls.map((c) => c.query)).toEqual(['?limit=200', '?cursor=1&limit=200']);
});

test('sales gives the error code, or network', async () => {
  expect(await createAdminService(fakeApi({ 'GET /admin/sales': refused('invalid', 400) }).api).sales(null, PAGE))
    .toEqual({ ok: false, error: 'invalid' });
  expect(await createAdminService(fakeApi({ 'GET /admin/sales': offline }).api).sales(null, PAGE)).toEqual({ ok: false, error: 'network' });
});

test('users sends the cursor after the first page', async () => {
  const { api, calls } = fakeApi();
  const service = createAdminService(api);
  const first = await service.users(null);
  expect(first.ok && first.data).toEqual({ items: [expect.objectContaining({ login: '+221771234567' })], nextCursor: 'next' });
  await service.users('next');
  expect(calls.map((c) => c.query)).toEqual(['', '?cursor=next']);
});

test('users gives the error code, or network', async () => {
  expect(await createAdminService(fakeApi({ 'GET /admin/users': refused('unauthorized', 401) }).api).users(null))
    .toEqual({ ok: false, error: 'unauthorized' });
  expect(await createAdminService(fakeApi({ 'GET /admin/users': offline }).api).users(null)).toEqual({ ok: false, error: 'network' });
});
