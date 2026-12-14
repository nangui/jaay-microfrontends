// Tops up the demo shops (shops.demo) with cash sales for today and yesterday, in each shop's
// time zone, so the till's home shows the day's sales and yesterday's. Run before a demo or a
// recording. Runs as the app role, one shop at a time, so row level security stays on.
// Leaves every existing sale, and the stock, as they are.
import { pathToFileURL } from 'node:url';
import { asc, eq, sql } from 'drizzle-orm';
import { createDb, createPool, type Db } from '../src/db/client.js';
import { shops } from '../src/db/schema.js';
import { withPlatform, withShop } from '../src/db/tenant.js';

/** Sales per day: yesterday's full day and today's so far differ, so both totals read apart. */
const PER_DAY = { yesterday: 28, today: 17 };

/**
 * One day's sales for one shop, between 08:00 and 21:00 local time, today only up to now (from
 * midnight when it is not 08:00 yet). Each has one to three of the shop's products, one to three
 * of each, at the catalog price, and a key made of the shop, the day and its number: a second run
 * finds its keys taken and adds nothing. A shop without products gets no sales.
 */
async function topUpDay(db: Db, shopId: string, daysAgo: 0 | 1, count: number): Promise<number> {
  const { rows } = await withShop(db, shopId, (tx) =>
    tx.execute<{ n: number }>(sql`
      with day as (
        select time_zone as tz, (now() at time zone time_zone)::date - ${daysAgo}::int as d from shops where id = ${shopId}
      ), hours as (
        select tz, d, (d + time '08:00') at time zone tz as open,
               case when ${daysAgo}::int = 0 then least(now(), (d + time '21:00') at time zone tz) else (d + time '21:00') at time zone tz end as close
        from day
      ), span as (
        select d, case when close > open then open else d::timestamp at time zone tz end as start, close as stop from hours
      ), plan as (
        select i, md5(${shopId}::text || '/' || span.d || '/' || i)::uuid as key,
               span.start + (i - random()) / ${count}::int * (span.stop - span.start) as at
        from span, generate_series(1, ${count}::int) as i
      ), lines as (
        select plan.key, p.id as product_id, p.price_fcfa, 1 + floor(random() * 3)::int as quantity
        from plan cross join lateral (
          select id, price_fcfa from products where shop_id = ${shopId} and plan.i > 0 order by random() limit 1 + floor(random() * 3)::int
        ) p
      ), added as (
        insert into sales (shop_id, total_fcfa, payment, idempotency_key, created_at)
        select ${shopId}, sum(lines.quantity * lines.price_fcfa), 'cash', plan.key, plan.at
        from plan join lines on lines.key = plan.key group by plan.key, plan.at
        on conflict (shop_id, idempotency_key) do nothing
        returning id, idempotency_key
      ), items as (
        insert into sale_items (sale_id, shop_id, product_id, quantity, unit_price_fcfa)
        select added.id, ${shopId}, lines.product_id, lines.quantity, lines.price_fcfa from added join lines on lines.key = added.idempotency_key
      )
      select count(*)::int as n from added`)
  );
  return rows[0].n;
}

export async function topUpDemoSales(db: Db): Promise<{ shop: string; today: number; yesterday: number }[]> {
  const demoShops = await withPlatform(db, (tx) => tx.select({ id: shops.id, name: shops.name }).from(shops).where(eq(shops.demo, true)).orderBy(asc(shops.name)));
  const report = [];
  for (const shop of demoShops) {
    const yesterday = await topUpDay(db, shop.id, 1, PER_DAY.yesterday);
    const today = await topUpDay(db, shop.id, 0, PER_DAY.today);
    report.push({ shop: shop.name, today, yesterday });
  }
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool();
  for (const { shop, today, yesterday } of await topUpDemoSales(createDb(pool))) {
    console.log(`${shop}: ${today} sales added today, ${yesterday} yesterday`);
  }
  await pool.end();
}
