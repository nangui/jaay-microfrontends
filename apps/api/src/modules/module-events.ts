import type { components } from '@jaay/contract/schema';
import type { Tx } from '../db/tenant.js';

export type ShopModule = components['schemas']['ShopModule'];
export type RealtimeMessage = components['schemas']['RealtimeMessage'];

/** Told about every module change, inside the transaction that made it (realtime, task 7). */
export interface ModuleEvents {
  publish(msg: RealtimeMessage, tx?: Tx): Promise<void>;
}

export const MODULE_EVENTS = Symbol('MODULE_EVENTS');

/** Until the realtime relay exists: changes are saved, nobody is told. */
export class NoModuleEvents implements ModuleEvents {
  async publish(): Promise<void> {}
}
