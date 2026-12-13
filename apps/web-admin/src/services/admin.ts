// The back-office's calls to the API. No Vue here: views get this through useAdminService().
import { call, type Result } from '@jaay/web-kit/result.js';
import type { AdminShop, Api, Sale, ShopModule, User } from '../types.js';

export interface Page<T> { items: T[]; nextCursor: string | null }

export interface AdminService {
  listShops(): Promise<Result<AdminShop[]>>;
  shopModules(shopId: string): Promise<Result<ShopModule[]>>;
  setModule(shopId: string, key: ShopModule['key'], active: boolean): Promise<Result<ShopModule>>;
  /** Newest first; `cursor` null for the first page. */
  sales(cursor: string | null, limit: number): Promise<Result<Page<Sale>>>;
  users(cursor: string | null): Promise<Result<Page<User>>>;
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
