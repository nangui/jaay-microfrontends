// Purchases and the billing portal, both on Polar. No Vue here: views get this through useBillingService().
import { call, type Result } from '@jaay/web-kit/result.js';
import type { Api, ModuleKey } from '../types.js';

export interface BillingService {
  /** The Polar checkout URL for the module's monthly subscription. */
  checkout(key: ModuleKey): Promise<Result<string>>;
  /** The Polar customer portal URL; `no_billing` when the shop never bought. */
  portal(): Promise<Result<string>>;
}

export function createBillingService(api: Api): BillingService {
  return {
    checkout: (key) => call(() => api.POST('/shops/me/modules/{key}/checkout', { params: { path: { key } } }), (d) => d.url),
    portal: () => call(() => api.POST('/shops/me/billing/portal'), (d) => d.url),
  };
}
