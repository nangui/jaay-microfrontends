import type { Client } from 'openapi-fetch';
import type { components, paths } from '@jaay/contract/schema';

/** What the host passes to the back-office remote. */
export type Api = Client<paths>;
export type ShopModule = components['schemas']['ShopModule'];
export type User = components['schemas']['User'];
export type Session = components['schemas']['Session'];
export type AdminShop = paths['/admin/shops']['get']['responses']['200']['content']['application/json']['shops'][number];
export type Sale = paths['/admin/sales']['get']['responses']['200']['content']['application/json']['items'][number];
