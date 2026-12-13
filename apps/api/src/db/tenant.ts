import { sql } from 'drizzle-orm';
import type { Db } from './client.js';

/** A transaction opened by withShop or withPlatform. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

/**
 * Runs fn in a transaction scoped to one shop: row level security then shows and accepts
 * only that shop's rows. set_config(..., true) is local to the transaction, so the setting
 * is gone when the pooled connection goes back to the pool.
 */
export function withShop<T>(db: Db, shopId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(shopId)) return Promise.reject(new Error('withShop: shop id must be a uuid'));
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.shop_id', ${shopId}, true)`);
    return fn(tx);
  });
}

/** Lets the rest of an open transaction see every shop, as withPlatform does. */
export async function asPlatform(tx: Tx): Promise<void> {
  await tx.execute(sql`select set_config('app.platform', 'on', true)`);
}

/** Runs fn in a transaction that sees every shop. Back office only. */
export function withPlatform<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await asPlatform(tx);
    return fn(tx);
  });
}
