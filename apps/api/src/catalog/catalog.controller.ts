import { Body, Controller, Get, Inject, Param, Patch, Post } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { Auth, Roles, Writes, type AuthContext } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { products } from '../db/schema.js';
import { isUuid, withShop } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { RequiresModule } from '../modules/requires-module.guard.js';

/** Upper bound of prices, stocks and thresholds: far below Postgres' integer limit, even added up. */
const MAX = 1_000_000_000;
const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX;
const productName = (v: unknown) => (typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 80 ? v.trim() : null);
const invalid = (message: string) => new ApiError(422, 'invalid', message);

const columns = { id: products.id, name: products.name, priceFcfa: products.priceFcfa, stock: products.stock, alertAt: products.alertAt };
// Accents sort with their letter (É with E), case ignored, whatever the database collation.
const byName = new Intl.Collator('fr', { sensitivity: 'base' });

@Controller('catalog')
@Roles('manager', 'cashier')
@RequiresModule('catalog')
export class CatalogController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get('products')
  async list(@Auth() auth: AuthContext) {
    const rows = await withShop(this.db, auth.shopId!, (tx) => tx.select(columns).from(products).where(eq(products.shopId, auth.shopId!)));
    return { products: rows.sort((a, b) => byName.compare(a.name, b.name) || a.id.localeCompare(b.id)) };
  }

  @Post('products')
  @Roles('manager')
  @Writes()
  async create(@Auth() auth: AuthContext, @Body() body: Record<string, unknown>) {
    const name = productName(body?.name);
    const { priceFcfa, stock = 0, alertAt = 0 } = body ?? {};
    if (!name || !whole(priceFcfa) || !whole(stock) || !whole(alertAt)) {
      throw invalid('A name (1 to 80) and a price are required; price, stock and threshold are whole numbers from 0');
    }
    const shopId = auth.shopId!;
    const [row] = await withShop(this.db, shopId, (tx) =>
      tx.insert(products).values({ shopId, name, priceFcfa, stock, alertAt }).returning(columns)
    );
    return row;
  }

  /** stockDelta is added in the database, so a sale made at the same time is never lost. */
  @Patch('products/:id')
  @Roles('manager')
  @Writes()
  async update(@Auth() auth: AuthContext, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    if (!isUuid(id)) throw new ApiError(404, 'not_found', 'No such product');
    const fields = ['name', 'priceFcfa', 'alertAt', 'stockDelta'].filter((k) => body?.[k] !== undefined);
    if (fields.length === 0) throw invalid('Change at least one of name, priceFcfa, alertAt, stockDelta');
    const set: { name?: string; priceFcfa?: number; alertAt?: number } = {};
    if (body.name !== undefined) set.name = productName(body.name) ?? undefined;
    if (body.name !== undefined && !set.name) throw invalid('A name is 1 to 80 characters');
    for (const key of ['priceFcfa', 'alertAt'] as const) {
      if (body[key] === undefined) continue;
      if (!whole(body[key])) throw invalid(`${key} is a whole number from 0`);
      set[key] = body[key];
    }
    const delta = body.stockDelta ?? 0;
    if (!Number.isInteger(delta) || Math.abs(delta as number) > MAX) throw invalid('stockDelta is a whole number');

    const shopId = auth.shopId!;
    return withShop(this.db, shopId, async (tx) => {
      const mine = and(eq(products.id, id), eq(products.shopId, shopId));
      const [row] = await tx
        .update(products)
        .set({ ...set, stock: sql`${products.stock} + ${delta}::int` })
        .where(and(mine, sql`${products.stock} + ${delta}::int between 0 and ${MAX}`))
        .returning(columns);
      if (row) return row;
      const [exists] = await tx.select({ id: products.id }).from(products).where(mine);
      if (!exists) throw new ApiError(404, 'not_found', 'No such product');
      throw invalid('The stock cannot go below 0');
    });
  }

  @Get('alerts')
  async alerts(@Auth() auth: AuthContext) {
    const shopId = auth.shopId!;
    const [row] = await withShop(this.db, shopId, (tx) =>
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(and(eq(products.shopId, shopId), sql`${products.stock} <= ${products.alertAt}`))
    );
    return row;
  }
}
