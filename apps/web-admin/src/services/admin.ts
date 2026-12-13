// The back-office's calls to the API. No Vue here: views get this through useAdminService().
import type { components } from '@jaay/contract/schema';
import type { AdminShop, Api, Sale, ShopModule, User } from '../types.js';

/** A code from the contract, or `network` when no answer came (offline, request refused by the browser). */
export type AdminError = components['schemas']['Error']['error']['code'] | 'network';
export type Result<T> = { ok: true; data: T } | { ok: false; error: AdminError };
export interface Page<T> { items: T[]; nextCursor: string | null }

export interface AdminService {
  listShops(): Promise<Result<AdminShop[]>>;
  shopModules(shopId: string): Promise<Result<ShopModule[]>>;
  setModule(shopId: string, key: ShopModule['key'], active: boolean): Promise<Result<ShopModule>>;
  /** Newest first; `cursor` null for the first page. */
  sales(cursor: string | null, limit: number): Promise<Result<Page<Sale>>>;
  users(cursor: string | null): Promise<Result<Page<User>>>;
}

interface Answer<T> { data?: T; error?: unknown }

async function call<T, U = T>(request: () => Promise<Answer<T>>, pick: (data: T) => U = (d) => d as unknown as U): Promise<Result<U>> {
  let answer: Answer<T>;
  try {
    answer = await request();
  } catch {
    return { ok: false, error: 'network' };
  }
  if (answer.data !== undefined) return { ok: true, data: pick(answer.data) };
  const code = (answer.error as { error?: { code?: AdminError } } | undefined)?.error?.code;
  return { ok: false, error: code ?? 'internal' };
}

export function createAdminService(api: Api): AdminService {
  return {
    listShops: () => call(() => api.GET('/admin/shops'), (d) => d.shops),
    shopModules: (shopId) => call(() => api.GET('/admin/shops/{shopId}/modules', { params: { path: { shopId } } }), (d) => d.modules),
    setModule: (shopId, key, active) =>
      call(() => api.PATCH('/admin/shops/{shopId}/modules/{key}', { params: { path: { shopId, key } }, body: { active } })),
    sales: (cursor, limit) =>
      call(() => api.GET('/admin/sales', { params: { query: cursor ? { cursor, limit } : { limit } } })),
    users: (cursor) => call(() => api.GET('/admin/users', { params: { query: cursor ? { cursor } : {} } })),
  };
}
