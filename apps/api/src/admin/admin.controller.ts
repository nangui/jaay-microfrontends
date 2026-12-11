import { Body, Controller, Get, Inject, Param, Patch } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { Auth, Roles, Writes, type AuthContext } from '../auth/roles.js';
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
  shops(@Auth() auth: AuthContext) {
    return withPlatform(this.db, async (tx) => {
      const [allShops, keys, states, sales] = await Promise.all([
        tx.select({ id: shops.id, name: shops.name }).from(shops).where(auth.role === 'demo' ? eq(shops.demo, true) : undefined).orderBy(shops.name),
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
  async shopModules(@Auth() auth: AuthContext, @Param('shopId') shopId: string) {
    shopIdOr404(shopId);
    if (auth.role === 'demo') {
      // The public demo account only sees the seeded showcase shops; others do not exist for it.
      const [shop] = await withPlatform(this.db, (tx) => tx.select({ id: shops.id }).from(shops).where(and(eq(shops.id, shopId), eq(shops.demo, true))));
      if (!shop) throw new ApiError(404, 'not_found', 'No such shop');
    }
    return { modules: await this.modules.list(shopId) };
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
