import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { signToken } from '../src/auth/token.js';
import { createDb, createPool } from '../src/db/client.js';
import { MODULE_EVENTS } from '../src/modules/module-events.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';

const pool = createPool(appConfig());
const db = createDb(pool);
const owner = new pg.Pool(ownerConfig(TEST_DB));
let app: NestNodeApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(db)] })
    .overrideProvider(MODULE_EVENTS)
    .useValue({ publish: async () => undefined })
    .compile();
  app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  await app.init();
  const { seed } = await import('../scripts/seed.js');
  await seed(db, { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' });
});
afterAll(async () => {
  await app.close();
  await Promise.all([pool.end(), owner.end()]);
});

/** The top-up's sales: the seeded history has no idempotency key. */
const added = async () =>
  (
    await owner.query(`
      select p.name, p.demo, s.id, s.total_fcfa, s.payment, s.created_by, s.created_at > now() as future,
             ((s.created_at at time zone p.time_zone)::date - (now() at time zone p.time_zone)::date) as day,
             (select coalesce(sum(i.quantity * i.unit_price_fcfa), 0)::int from sale_items i where i.sale_id = s.id) as lines,
             (select count(*)::int from sale_items i join products q on q.id = i.product_id and q.shop_id = s.shop_id where i.sale_id = s.id) as own_lines,
             (select count(*)::int from sale_items i where i.sale_id = s.id) as all_lines
      from sales s join shops p on p.id = s.shop_id where s.idempotency_key is not null and s.created_by is null`)
  ).rows;

const tillToday = async (name: string) => {
  const { rows } = await owner.query('select id from shops where demo and name = $1', [name]);
  const token = await signToken({ sub: randomUUID(), role: 'manager', shopId: rows[0].id });
  return (await app.inject({ method: 'GET', url: '/till/today', headers: { authorization: `Bearer ${token}` } })).json();
};

describe('demo sales top-up', () => {
  test("adds cash sales with lines for today, up to now, and yesterday in each demo shop's time zone, once", async () => {
    const { topUpDemoSales } = await import('../scripts/demo-sales.js');
    // Far from UTC, so a day counted in UTC would show.
    await owner.query("update shops set time_zone = 'Pacific/Kiritimati' where demo and name = 'Épicerie Sarr'");
    const real = await owner.query("insert into shops (name) values ('Boutique Réelle') returning id");
    await owner.query("insert into products (shop_id, name, price_fcfa, stock) values ($1, 'Riz', 4500, 10)", [real.rows[0].id]);
    const before = await tillToday('Boutique Ndiaye');
    const stock = (await owner.query('select sum(stock)::int as n from products')).rows[0].n;

    const report = await topUpDemoSales(db);
    const rows = await added();
    for (const shop of ['Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché']) {
      const mine = rows.filter((r) => r.name === shop);
      const today = mine.filter((r) => r.day === 0).length;
      const yesterday = mine.filter((r) => r.day === -1).length;
      expect(today, shop).toBeGreaterThan(0);
      expect(yesterday, shop).toBeGreaterThan(today);
      expect(mine).toHaveLength(today + yesterday);
      expect(report).toContainEqual({ shop, today, yesterday });
    }
    expect(rows.every((r) => r.demo)).toBe(true);
    expect(rows.some((r) => r.future)).toBe(false);
    expect(rows.every((r) => r.payment === 'cash' && r.all_lines >= 1 && r.own_lines === r.all_lines && r.lines === r.total_fcfa)).toBe(true);
    expect((await owner.query('select count(*)::int as n from sales where shop_id = $1', [real.rows[0].id])).rows[0].n).toBe(0);
    // The catalog stays as seeded: stock alerts are part of the demo.
    expect((await owner.query('select sum(stock)::int as n from products')).rows[0].n).toBe(stock);

    const after = await tillToday('Boutique Ndiaye');
    const ndiaye = report.find((r: { shop: string }) => r.shop === 'Boutique Ndiaye')!;
    expect(after.count).toBe(before.count + ndiaye.today);
    expect(after.totalFcfa).toBeGreaterThan(0);
    expect(after.yesterdayTotalFcfa).toBeGreaterThan(0);
    expect(after.totalFcfa).not.toBe(after.yesterdayTotalFcfa);

    const again = await topUpDemoSales(db);
    expect(again.every((r: { today: number; yesterday: number }) => r.today === 0 && r.yesterday === 0)).toBe(true);
    expect(await added()).toHaveLength(rows.length);
  });
});
