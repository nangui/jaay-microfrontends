import createClient from 'openapi-fetch';
import { vi } from 'vitest';
import type { paths } from '@jaay/contract/schema';
import type { AdminService } from '../src/services/admin.js';
import type { AdminShop, Sale, Session, ShopModule, User } from '../src/types.js';

export const NDIAYE = '0b7c6f1e-5d1a-4c55-9f43-2f9ad7b6c001';
export const SARR = '0b7c6f1e-5d1a-4c55-9f43-2f9ad7b6c002';
export const PAGE = 200;
export const PAGES = 4;

export function mod(key: ShopModule['key'], active: boolean, position: number): ShopModule {
  const names = { till: 'Caisse', catalog: 'Catalogue & stock', credit: 'Crédit client' } as const;
  const paid = key === 'credit';
  return { key, name: names[key], active, position, included: !paid, priceFcfa: paid ? 5000 : null, charged: null, source: paid && active ? 'admin' : 'included' };
}

export function session(role: 'super_admin' | 'demo' = 'super_admin'): Session {
  return { token: 't', refreshToken: 'r', expiresAt: '2026-12-13T10:15:00.000Z', user: { id: 'a1', role, shopId: null, shopName: null, login: `${role}@jaay.example` } };
}

const SHOPS: AdminShop[] = [
  { id: NDIAYE, name: 'Boutique Ndiaye', sales7d: 1204000, modules: [{ key: 'till', active: true }, { key: 'catalog', active: true }, { key: 'credit', active: false }] },
  { id: SARR, name: 'Épicerie Sarr', sales7d: 846500, modules: [{ key: 'till', active: true }, { key: 'catalog', active: true }, { key: 'credit', active: false }] },
];
const modules = (shopId: string) => shopId === NDIAYE
  ? [mod('till', true, 1), mod('catalog', true, 2), mod('credit', false, 3)]
  : [mod('catalog', true, 1), mod('till', true, 2), mod('credit', false, 3)];
/** Sales come in PAGES pages of PAGE rows; the cursor is the page number. */
function salesPage(cursor: string | null) {
  const page = Number(cursor ?? 0);
  const items: Sale[] = Array.from({ length: PAGE }, (_, i) => ({
    id: String(page * PAGE + i + 1), shopId: NDIAYE, shopName: 'Boutique Ndiaye', totalFcfa: 1500 + i, createdAt: '2026-12-11T10:00:00Z',
  }));
  return { items, nextCursor: page + 1 < PAGES ? String(page + 1) : null };
}
const usersPage = (cursor: string | null): { items: User[]; nextCursor: string | null } => cursor
  ? { items: [{ id: 'u3', role: 'cashier', shopId: SARR, shopName: 'Épicerie Sarr', login: 'fatou@jaay.example' }], nextCursor: null }
  : { items: [{ id: 'u1', role: 'manager', shopId: NDIAYE, shopName: 'Boutique Ndiaye', login: '+221771234567' }], nextCursor: 'next' };

/** A fake AdminService for view tests, on the same data as fakeApi. */
export function fakeService(overrides: Partial<AdminService> = {}) {
  const service = {
    listShops: vi.fn(async () => ({ ok: true as const, data: SHOPS })),
    shopModules: vi.fn(async (shopId: string) => ({ ok: true as const, data: modules(shopId) })),
    setModule: vi.fn(async (_shopId: string, key: ShopModule['key'], active: boolean) => ({ ok: true as const, data: mod(key, active, 3) })),
    sales: vi.fn(async (cursor: string | null) => ({ ok: true as const, data: salesPage(cursor) })),
    users: vi.fn(async (cursor: string | null) => ({ ok: true as const, data: usersPage(cursor) })),
  };
  return Object.assign(service, overrides) as typeof service & AdminService;
}

export interface Call { method: string; path: string; query: string; body: unknown }
type Route = (body: unknown, query: URLSearchParams) => [number, unknown];

/** A real openapi-fetch client on a fake server. */
export function fakeApi(routes: Record<string, Route> = {}) {
  const calls: Call[] = [];
  const defaults: Record<string, Route> = {
    'GET /admin/shops': () => [200, { shops: SHOPS }],
    [`GET /admin/shops/${NDIAYE}/modules`]: () => [200, { modules: modules(NDIAYE) }],
    [`GET /admin/shops/${SARR}/modules`]: () => [200, { modules: modules(SARR) }],
    [`PATCH /admin/shops/${NDIAYE}/modules/credit`]: (body) => [200, mod('credit', (body as { active: boolean }).active, 3)],
    'GET /admin/sales': (_b, q) => [200, salesPage(q.get('cursor'))],
    'GET /admin/users': (_b, q) => [200, usersPage(q.get('cursor'))],
    ...routes,
  };
  const api = createClient<paths>({
    baseUrl: 'http://api.test',
    fetch: async (request: Request) => {
      const url = new URL(request.url);
      const text = await request.text();
      const body = text ? JSON.parse(text) : undefined;
      calls.push({ method: request.method, path: url.pathname, query: url.search, body });
      const route = defaults[`${request.method} ${url.pathname}`];
      const [status, payload] = route ? route(body, url.searchParams) : [404, { error: { code: 'not_found', message: url.pathname } }];
      return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
    },
  });
  return { api, calls };
}
