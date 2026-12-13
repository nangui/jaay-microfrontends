import { Body, Controller, Get, Headers, Inject, Post, Res } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { and, eq, gte, sql } from 'drizzle-orm';
import { Auth, Roles, Writes, type AuthContext } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { products, saleItems, sales } from '../db/schema.js';
import { isUuid, withShop, type Tx } from '../db/tenant.js';
import { CreditService } from '../credit/credit.service.js';
import { ApiError, idempotencyMismatch } from '../http/api-error.js';
import { RequiresModule } from '../modules/requires-module.guard.js';

const MAX_LINES = 100;
const MAX_QUANTITY = 10_000;
/** The contract's bound on amounts (NonNegativeInt), far below Postgres' integer limit. */
const MAX_TOTAL = 1_000_000_000;
const invalid = (message: string) => new ApiError(422, 'invalid', message);

const saleColumns = { id: sales.id, totalFcfa: sales.totalFcfa, payment: sales.payment, customerId: sales.customerId, createdAt: sales.createdAt };
type SaleRow = { id: bigint; totalFcfa: number; payment: 'cash' | 'credit'; customerId: string | null; createdAt: Date };
const toSale = (row: SaleRow) => ({ ...row, id: String(row.id), createdAt: row.createdAt.toISOString() });

/**
 * The cart as [productId, quantity] lines, a product listed twice merged into one line, sorted
 * by product: two carts sharing products lock their rows in the same order, so never deadlock.
 */
function parseCart(body: Record<string, unknown> | undefined): [string, number][] {
  const items = body?.items;
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_LINES) throw invalid(`items holds 1 to ${MAX_LINES} lines`);
  const lines = new Map<string, number>();
  for (const item of items as { productId?: unknown; quantity?: unknown }[]) {
    const { productId, quantity } = item ?? {};
    if (typeof productId !== 'string' || !isUuid(productId)) throw invalid('productId is a UUID');
    if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_QUANTITY) {
      throw invalid(`quantity is a whole number from 1 to ${MAX_QUANTITY}`);
    }
    const id = productId.toLowerCase();
    lines.set(id, (lines.get(id) ?? 0) + (quantity as number));
  }
  return [...lines].sort(([a], [b]) => a.localeCompare(b));
}

/** Who owes the sale: a customer with 'credit', nobody with 'cash'. */
function parseCustomer(body: Record<string, unknown> | undefined): string | null {
  const { payment, customerId } = body ?? {};
  if (payment === 'cash' && customerId === undefined) return null;
  if (payment === 'credit' && typeof customerId === 'string' && isUuid(customerId)) return customerId.toLowerCase();
  throw invalid("payment is 'cash', or 'credit' with the customerId who owes the sale");
}

@Controller('till')
@Roles('manager', 'cashier')
@RequiresModule('till')
export class TillController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly adapterHost: HttpAdapterHost,
    private readonly credit: CreditService
  ) {}

  /** 201 for a new sale, 200 for one already recorded with this key: the status is chosen here. */
  @Post('sales')
  @Writes()
  async sell(@Auth() auth: AuthContext, @Headers('idempotency-key') key: unknown, @Body() body: Record<string, unknown>, @Res() res: unknown) {
    if (typeof key !== 'string' || !isUuid(key)) throw invalid('An Idempotency-Key header holding a UUID is required');
    const customerId = parseCustomer(body);
    const lines = parseCart(body);
    const { sale, created } = await withShop(this.db, auth.shopId!, (tx) => this.record(tx, auth, key, lines, customerId));
    this.adapterHost.httpAdapter.reply(res, toSale(sale), created ? 201 : 200);
  }

  /**
   * One transaction: the sale, its lines, every stock change and, on credit, the customer's debt
   * are written together or not at all.
   */
  private async record(tx: Tx, auth: AuthContext, key: string, lines: [string, number][], customerId: string | null): Promise<{ sale: SaleRow; created: boolean }> {
    const shopId = auth.shopId!;
    // The unique (shop, key) index makes a concurrent retry wait here for the first one to end:
    // committed, the retry finds its sale; rolled back, the retry records the sale itself.
    const [header] = await tx
      .insert(sales)
      .values({ shopId, totalFcfa: 0, payment: 'cash', idempotencyKey: key, createdBy: auth.userId })
      .onConflictDoNothing({ target: [sales.shopId, sales.idempotencyKey] })
      .returning(saleColumns);
    if (!header) {
      const [sale] = await tx.select(saleColumns).from(sales).where(and(eq(sales.shopId, shopId), eq(sales.idempotencyKey, key)));
      // The recorded lines are one per product, as parseCart merges them.
      const recorded = await tx.select({ productId: saleItems.productId, quantity: saleItems.quantity }).from(saleItems).where(eq(saleItems.saleId, sale.id));
      const cart = new Map(lines);
      const sameCart = recorded.length === cart.size && recorded.every((r) => cart.get(r.productId) === r.quantity);
      if (!sameCart || sale.payment !== (customerId ? 'credit' : 'cash') || sale.customerId !== customerId) throw idempotencyMismatch();
      return { sale, created: false };
    }
    // A retry above answers the sale it recorded, even if credit was turned off since.
    if (customerId) await this.credit.lockForSale(tx, shopId, customerId);

    let total = 0;
    const items: (typeof saleItems.$inferInsert)[] = [];
    for (const [productId, quantity] of lines) {
      const mine = and(eq(products.id, productId), eq(products.shopId, shopId));
      // Taken only if enough is left, re-checked after any concurrent sale of the same row.
      const [taken] = await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${quantity}::int` })
        .where(and(mine, gte(products.stock, quantity)))
        .returning({ priceFcfa: products.priceFcfa });
      if (!taken) {
        const [exists] = await tx.select({ id: products.id }).from(products).where(mine);
        if (!exists) throw new ApiError(404, 'not_found', 'No such product');
        throw new ApiError(409, 'out_of_stock', 'Not enough stock for this product', { productId });
      }
      total += taken.priceFcfa * quantity;
      items.push({ saleId: header.id, shopId, productId, quantity, unitPriceFcfa: taken.priceFcfa });
    }
    if (total > MAX_TOTAL) throw invalid(`A sale totals at most ${MAX_TOTAL} FCFA`);
    await tx.insert(saleItems).values(items);
    const payment = customerId ? 'credit' : 'cash';
    const [sale] = await tx.update(sales).set({ totalFcfa: total, payment, customerId }).where(eq(sales.id, header.id)).returning(saleColumns);
    if (customerId) await this.credit.addPurchase(tx, shopId, auth.userId, customerId, header.id, total);
    return { sale, created: true };
  }

  /** Today's and yesterday's sales, the days counted in the shop's time zone by Postgres. */
  @Get('today')
  async today(@Auth() auth: AuthContext) {
    const shopId = auth.shopId!;
    const { rows } = await withShop(this.db, shopId, (tx) =>
      tx.execute<{ total: string; count: number; yesterday: string }>(sql`
        with day as (select time_zone as tz, (now() at time zone time_zone)::date as today from shops where id = ${shopId})
        select coalesce(sum(s.total_fcfa) filter (where (s.created_at at time zone day.tz)::date = day.today), 0)::bigint as "total",
               (count(s.id) filter (where (s.created_at at time zone day.tz)::date = day.today))::int as "count",
               coalesce(sum(s.total_fcfa) filter (where (s.created_at at time zone day.tz)::date = day.today - 1), 0)::bigint as "yesterday"
        from day left join sales s on s.shop_id = ${shopId} and s.created_at >= (day.today - 1)::timestamp at time zone day.tz`)
    );
    const [row] = rows;
    return { totalFcfa: Number(row.total), count: row.count, yesterdayTotalFcfa: Number(row.yesterday) };
  }
}
