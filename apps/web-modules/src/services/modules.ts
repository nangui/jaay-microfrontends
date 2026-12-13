// The shop's modules and figures. No Vue here: views get this through useModulesService().
import { call, type Result } from '@jaay/web-kit/result.js';
import type { Api, ModuleKey, ShopModule } from '../types.js';

export interface ShopStats { sales7d: number; connectedPhones: number }

export interface ModulesService {
  list(): Promise<Result<ShopModule[]>>;
  stats(): Promise<Result<ShopStats>>;
  /** `keys`: every module, active first; gives the order the server saved. */
  reorder(keys: ModuleKey[]): Promise<Result<ShopModule[]>>;
}

export function createModulesService(api: Api): ModulesService {
  return {
    list: () => call(() => api.GET('/shops/me/modules'), (d) => d.modules),
    stats: () => call(() => api.GET('/shops/me/stats')),
    reorder: (keys) => call(() => api.PUT('/shops/me/modules/order', { body: { keys } }), (d) => d.modules),
  };
}
