import { Controller, Get, Inject } from '@nestjs/common';
import { and, eq, gt, sql } from 'drizzle-orm';
import { Auth, Roles, type AuthContext } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { sales } from '../db/schema.js';
import { withShop } from '../db/tenant.js';
import { Presence } from '../realtime/presence.js';
import { ModulesService } from './modules.service.js';

@Controller('shops/me/stats')
@Roles('manager', 'cashier')
export class StatsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly modules: ModulesService
  ) {}

  @Get()
  async stats(@Auth() auth: AuthContext) {
    const shopId = auth.shopId!;
    const [sales7d, connectedPhones, modules] = await Promise.all([
      withShop(this.db, shopId, async (tx) => {
        const [row] = await tx
          .select({ n: sql<number>`coalesce(sum(${sales.totalFcfa}), 0)::bigint`.mapWith(Number) })
          .from(sales)
          .where(and(eq(sales.shopId, shopId), gt(sales.createdAt, sql`now() - interval '7 days'`)));
        return row.n;
      }),
      Presence.connected(this.db, shopId),
      this.modules.list(shopId),
    ]);
    return { sales7d, connectedPhones, activeModules: modules.filter((m) => m.active).length };
  }
}
