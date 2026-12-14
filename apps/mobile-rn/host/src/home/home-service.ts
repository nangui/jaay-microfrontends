// What the shop's home reads from the API. No React here: screens get this as a prop.
import type { ApiClient } from '../api/client';
import { call, type Result } from '../api/result';
import type { components } from '../api/schema';

export type ShopModule = components['schemas']['ShopModule'];
export type TillDay = components['schemas']['TillDay'];

export interface HomeService {
  /** Every module of the shop with its state, in the shop's order. */
  modules(): Promise<Result<ShopModule[]>>;
  /** Today's and yesterday's sales; `module_inactive` when the till is not active. */
  tillToday(): Promise<Result<TillDay>>;
  /** How many products need restocking; `module_inactive` when the catalog is not active. */
  catalogAlerts(): Promise<Result<number>>;
}

export function createHomeService(api: ApiClient): HomeService {
  return {
    modules: () => call(() => api.GET('/shops/me/modules'), (body) => body.modules),
    tillToday: () => call(() => api.GET('/till/today')),
    catalogAlerts: () => call(() => api.GET('/catalog/alerts'), (body) => body.count),
  };
}
