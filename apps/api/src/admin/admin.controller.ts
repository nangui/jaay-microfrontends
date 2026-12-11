import { Body, Controller, Get, Inject, Param, Patch } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Roles, Writes } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { modules, shopModules, shops } from '../db/schema.js';
import { isUuid, withPlatform } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { MODULE_ORDER, ModulesService } from '../modules/modules.service.js';

const shopIdOr404 = (shopId: string) => {
  if (!isUuid(shopId)) throw new ApiError(404, 'not_found', 'No such shop');
  return shopId;
};

@Controller('admin')
@Roles('super_admin', 'demo')
export class AdminController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly modules: ModulesService
  ) {}

  @Get('shops')
  shops() {
    return withPlatform(this.db, async (tx) => {
      const [allShops, keys, states, sales] = await Promise.all([
        tx.select({ id: shops.id, name: shops.name }).from(shops).orderBy(shops.name),
        tx.select({ key: modules.key }).from(modules),
        tx.select({ shopId: shopModules.shopId, key: shopModules.moduleKey, active: shopModules.active }).from(shopModules),
        tx.execute<{ shop_id: string; n: number }>(
          sql`select shop_id, sum(total_fcfa)::bigint as n from sales where created_at > now() - interval '7 days' group by shop_id`
        ),
      ]);
      const ordered = keys.map((k) => k.key).sort((a, b) => MODULE_ORDER.indexOf(a) - MODULE_ORDER.indexOf(b));
      const sales7d = new Map(sales.rows.map((r) => [r.shop_id, Number(r.n)]));
      return {
        shops: allShops.map((shop) => ({
          ...shop,
          sales7d: sales7d.get(shop.id) ?? 0,
          modules: ordered.map((key) => ({ key, active: states.some((s) => s.shopId === shop.id && s.key === key && s.active) })),
        })),
      };
    });
  }

  @Get('shops/:shopId/modules')
  async shopModules(@Param('shopId') shopId: string) {
    return { modules: await this.modules.list(shopIdOr404(shopId)) };
  }

  @Patch('shops/:shopId/modules/:key')
  @Writes()
  async setModule(@Param('shopId') shopId: string, @Param('key') key: string, @Body() body: { active?: unknown }) {
    shopIdOr404(shopId);
    if (typeof body?.active !== 'boolean') throw new ApiError(422, 'invalid', 'active must be true or false');
    const after = await this.modules.setActive(shopId, key, body.active, 'admin');
    return after.find((m) => m.key === key);
  }
}
