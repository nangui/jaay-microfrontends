import { render } from '@testing-library/vue';
import { expect, test } from 'vitest';
import { defineComponent, h } from 'vue';
import { createBillingService } from '../src/services/billing.js';
import { createModulesService } from '../src/services/modules.js';
import { useBillingService, useModulesService, useTeamService } from '../src/services/inject.js';
import { createTeamService } from '../src/services/team.js';
import { fakeApi, mod, session, startModules } from './fixtures.js';

const offline = () => { throw new TypeError('Failed to fetch'); };
const refused = (code: string, status = 500) => () => [status, { error: { code, message: 'x' } }] as [number, unknown];
const cashier = { login: 'fatou@jaay.example', password: 'pikine-2026' };

test('modules.list gives the shop’s modules, the API error code, or network', async () => {
  expect(await createModulesService(fakeApi().api).list()).toEqual({ ok: true, data: startModules() });
  expect(await createModulesService(fakeApi({ 'GET /shops/me/modules': refused('forbidden', 403) }).api).list())
    .toEqual({ ok: false, error: 'forbidden' });
  expect(await createModulesService(fakeApi({ 'GET /shops/me/modules': offline }).api).list()).toEqual({ ok: false, error: 'network' });
});

test('modules.stats gives the figures, the API error code, or network', async () => {
  const result = await createModulesService(fakeApi().api).stats();
  expect(result.ok && [result.data.sales7d, result.data.connectedPhones]).toEqual([1204000, 2]);
  expect(await createModulesService(fakeApi({ 'GET /shops/me/stats': refused('unauthorized', 401) }).api).stats())
    .toEqual({ ok: false, error: 'unauthorized' });
  expect(await createModulesService(fakeApi({ 'GET /shops/me/stats': offline }).api).stats()).toEqual({ ok: false, error: 'network' });
});

test('modules.reorder sends PUT with every key and gives the saved order', async () => {
  const { api, calls } = fakeApi();
  const result = await createModulesService(api).reorder(['catalog', 'till', 'credit']);
  expect(result).toEqual({ ok: true, data: [mod('catalog', true, 1), mod('till', true, 2), mod('credit', false, 3)] });
  expect(calls).toEqual([{ method: 'PUT', path: '/shops/me/modules/order', body: { keys: ['catalog', 'till', 'credit'] } }]);
});

test('modules.reorder gives the error code, internal for a body without one, or network', async () => {
  const path = 'PUT /shops/me/modules/order';
  const keys = ['catalog', 'till', 'credit'] as const;
  expect(await createModulesService(fakeApi({ [path]: refused('invalid', 422) }).api).reorder([...keys])).toEqual({ ok: false, error: 'invalid' });
  expect(await createModulesService(fakeApi({ [path]: () => [502, 'Bad gateway'] }).api).reorder([...keys])).toEqual({ ok: false, error: 'internal' });
  expect(await createModulesService(fakeApi({ [path]: offline }).api).reorder([...keys])).toEqual({ ok: false, error: 'network' });
});

test('team.list gives the users, the API error code, or network', async () => {
  expect(await createTeamService(fakeApi().api).list()).toEqual({ ok: true, data: [session().user] });
  expect(await createTeamService(fakeApi({ 'GET /shops/me/users': refused('forbidden', 403) }).api).list()).toEqual({ ok: false, error: 'forbidden' });
  expect(await createTeamService(fakeApi({ 'GET /shops/me/users': offline }).api).list()).toEqual({ ok: false, error: 'network' });
});

test('team.addCashier sends the login and password and gives the new user, or the error', async () => {
  const created = { id: 'u2', role: 'cashier', shopId: session().user.shopId, shopName: 'Boutique Ndiaye', login: cashier.login };
  const { api, calls } = fakeApi({ 'POST /shops/me/users': () => [201, created] });
  expect(await createTeamService(api).addCashier(cashier)).toEqual({ ok: true, data: created });
  expect(calls).toEqual([{ method: 'POST', path: '/shops/me/users', body: cashier }]);
  expect(await createTeamService(fakeApi({ 'POST /shops/me/users': refused('login_taken', 409) }).api).addCashier(cashier))
    .toEqual({ ok: false, error: 'login_taken' });
  expect(await createTeamService(fakeApi({ 'POST /shops/me/users': offline }).api).addCashier(cashier)).toEqual({ ok: false, error: 'network' });
});

test('billing.checkout gives the Polar checkout URL, the API error code, or network', async () => {
  const { api, calls } = fakeApi();
  expect(await createBillingService(api).checkout('credit')).toEqual({ ok: true, data: 'https://sandbox.polar.sh/checkout/abc' });
  expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST /shops/me/modules/credit/checkout']);
  const path = 'POST /shops/me/modules/credit/checkout';
  expect(await createBillingService(fakeApi({ [path]: refused('already_active', 409) }).api).checkout('credit'))
    .toEqual({ ok: false, error: 'already_active' });
  expect(await createBillingService(fakeApi({ [path]: offline }).api).checkout('credit')).toEqual({ ok: false, error: 'network' });
});

test('billing.portal gives the Polar portal URL, the API error code, or network', async () => {
  const path = 'POST /shops/me/billing/portal';
  expect(await createBillingService(fakeApi({ [path]: () => [200, { url: 'https://sandbox.polar.sh/portal/xyz' }] }).api).portal())
    .toEqual({ ok: true, data: 'https://sandbox.polar.sh/portal/xyz' });
  expect(await createBillingService(fakeApi({ [path]: refused('no_billing', 404) }).api).portal()).toEqual({ ok: false, error: 'no_billing' });
  expect(await createBillingService(fakeApi({ [path]: offline }).api).portal()).toEqual({ ok: false, error: 'network' });
});

test('each useXService() without a provider throws a clear error', () => {
  for (const [use, name] of [[useModulesService, 'ModulesService'], [useTeamService, 'TeamService'], [useBillingService, 'BillingService']] as const) {
    const Orphan = defineComponent({ setup: () => (use(), () => h('p')) });
    expect(() => render(Orphan)).toThrow(`no ${name} provided`);
  }
});
