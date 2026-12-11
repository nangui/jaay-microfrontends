import { and, eq, gt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { wsPresence } from '../db/schema.js';
import { withPlatform, withShop } from '../db/tenant.js';

/** Rows older than this are instances that stopped without cleaning up. */
const FRESH = sql`now() - interval '60 seconds'`;

/** Each instance writes how many clients it holds per shop; refreshed every 30 s. */
export class Presence {
  constructor(
    private readonly db: Db,
    private readonly instanceId: string
  ) {}

  /** Replaces this instance's rows. A system write across shops, hence platform mode. */
  save(counts: Map<string, number>): Promise<void> {
    return withPlatform(this.db, async (tx) => {
      await tx.delete(wsPresence).where(eq(wsPresence.instanceId, this.instanceId));
      const rows = [...counts].map(([shopId, connections]) => ({ instanceId: this.instanceId, shopId, connections }));
      if (rows.length) await tx.insert(wsPresence).values(rows);
    });
  }

  static connected(db: Db, shopId: string): Promise<number> {
    return withShop(db, shopId, async (tx) => {
      const [row] = await tx
        .select({ n: sql<number>`coalesce(sum(${wsPresence.connections}), 0)::int` })
        .from(wsPresence)
        .where(and(eq(wsPresence.shopId, shopId), gt(wsPresence.seenAt, FRESH)));
      return row.n;
    });
  }
}
