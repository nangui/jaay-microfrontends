import createClient from 'openapi-fetch';
import { ref, shallowRef } from 'vue';
import type { paths } from '@jaay/contract/schema';
import type { RealtimeMessage, Session, ShopModule } from '../src/types.js';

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
    'PUT /shops/me/modules/order': (body) => {
      const keys = (body as { keys: string[] }).keys;
      const byKey = new Map(startModules().map((m) => [m.key, m]));
      return [200, { modules: keys.map((k, i) => ({ ...byKey.get(k as ShopModule['key'])!, position: i + 1 })) }];
    },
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
