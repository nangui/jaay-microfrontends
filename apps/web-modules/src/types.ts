import type { Client } from 'openapi-fetch';
import type { Ref, ShallowRef } from 'vue';
import type { components, paths } from '@jaay/contract/schema';

/** What the host passes to the remote: its API client, its live connection and the session. */
export type Api = Client<paths>;
export type ShopModule = components['schemas']['ShopModule'];
export type ModuleKey = ShopModule['key'];
export type User = components['schemas']['User'];
export type Session = components['schemas']['Session'];
export type RealtimeMessage = components['schemas']['RealtimeMessage'];
export interface Realtime {
  connected: Readonly<Ref<boolean>>;
  last: Readonly<ShallowRef<RealtimeMessage | null>>;
}
export type Navigate = (url: string) => void;
