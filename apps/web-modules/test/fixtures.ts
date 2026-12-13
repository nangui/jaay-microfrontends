import createClient from 'openapi-fetch';
import { vi } from 'vitest';
import { ref, shallowRef } from 'vue';
import type { paths } from '@jaay/contract/schema';
import { applyOrder } from '../src/order.js';
import type { BillingService } from '../src/services/billing.js';
import { billingServiceKey, modulesServiceKey, teamServiceKey } from '../src/services/inject.js';
import type { ModulesService } from '../src/services/modules.js';
import type { TeamService } from '../src/services/team.js';
import type { ModuleKey, RealtimeMessage, Session, ShopModule } from '../src/types.js';

export const SHOP = '0b7c6f1e-5d1a-4c55-9f43-2f9ad7b6c001';

export function mod(key: ShopModule['key'], active: boolean, position: number): ShopModule {
  const names = { till: 'Caisse', catalog: 'Catalogue & stock', credit: 'Crédit client' } as const;
  const paid = key === 'credit';
  return {
    key, name: names[key], active, position, included: !paid,
    priceFcfa: paid ? 5000 : null, charged: paid ? { amount: 762, currency: 'eur' } : null,
    source: paid && active ? 'subscription' : 'included',
  };
}

export const startModules = () => [mod('till', true, 1), mod('catalog', true, 2), mod('credit', false, 3)];

export function session(role: 'manager' | 'cashier' = 'manager'): Session {
  return { token: 't', refreshToken: 'r', expiresAt: '2026-12-13T10:15:00.000Z', user: { id: 'u1', role, shopId: SHOP, shopName: 'Boutique Ndiaye', login: '+221771234567' } };
}

export function changed(modules: ShopModule[]): RealtimeMessage {
  return { v: 1, type: 'modules.changed', shopId: SHOP, modules, emittedAt: new Date().toISOString() };
}

export interface Call { method: string; path: string; body: unknown }

/** A real openapi-fetch client on a fake server: records each call, answers from `routes`. */
export function fakeApi(routes: Record<string, (body: unknown) => [number, unknown]> = {}) {
  const calls: Call[] = [];
  const defaults: Record<string, (body: unknown) => [number, unknown]> = {
    'GET /shops/me/modules': () => [200, { modules: startModules() }],
    'GET /shops/me/stats': () => [200, { sales7d: 1204000, connectedPhones: 2, activeModules: 2 }],
    'PUT /shops/me/modules/order': (body) => [200, { modules: applyOrder(startModules(), (body as { keys: ModuleKey[] }).keys) }],
    'POST /shops/me/modules/credit/checkout': () => [200, { url: 'https://sandbox.polar.sh/checkout/abc' }],
    'GET /shops/me/users': () => [200, { users: [session().user] }],
    ...routes,
  };
  const api = createClient<paths>({
    baseUrl: 'http://api.test',
    fetch: async (request: Request) => {
      const path = new URL(request.url).pathname;
      const text = await request.text();
      const body = text ? JSON.parse(text) : undefined;
      calls.push({ method: request.method, path, body });
      const route = defaults[`${request.method} ${path}`];
      const [status, payload] = route ? route(body) : [404, { error: { code: 'not_found', message: path } }];
      return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
    },
  });
  return { api, calls };
}

export const fakeRealtime = () => ({ connected: ref(true), last: shallowRef<RealtimeMessage | null>(null) });

const ok = <T>(data: T) => ({ ok: true as const, data });

/** Fake services for view tests, on the same data as fakeApi; give `provide` to global.provide. */
export function fakeServices(o: { modules?: Partial<ModulesService>; team?: Partial<TeamService>; billing?: Partial<BillingService> } = {}) {
  const modules = Object.assign({
    list: vi.fn(async () => ok(startModules())),
    stats: vi.fn(async () => ok({ sales7d: 1204000, connectedPhones: 2 })),
    reorder: vi.fn(async (keys: ModuleKey[]) => ok(applyOrder(startModules(), keys))),
  }, o.modules);
  const team = Object.assign({
    list: vi.fn(async () => ok([session().user])),
    addCashier: vi.fn(async ({ login }: { login: string }) => ok({ ...session('cashier').user, id: 'u2', login })),
  }, o.team);
  const billing = Object.assign({
    checkout: vi.fn(async (_key: ModuleKey) => ok('https://sandbox.polar.sh/checkout/abc')),
    portal: vi.fn(async () => ok('https://sandbox.polar.sh/portal/xyz')),
  }, o.billing);
  return { modules, team, billing, provide: { [modulesServiceKey]: modules, [teamServiceKey]: team, [billingServiceKey]: billing } };
}
