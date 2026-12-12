import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestNodeApplication } from '@nestjs/platform-node';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from '../src/app.factory.js';
import { signToken } from '../src/auth/token.js';
import { createDb, createPool } from '../src/db/client.js';
import { expectContract } from './contract.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';

const pool = createPool(appConfig());
const owner = new pg.Pool(ownerConfig(TEST_DB));
let app: NestNodeApplication;
let admin: string;
let demo: string;
let shopId: string;

beforeAll(async () => {
  app = await createApp(createDb(pool));
  await app.init();
  admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
  demo = await signToken({ sub: randomUUID(), role: 'demo', shopId: null });
  const { rows } = await owner.query<{ id: string }>("insert into shops (name) values ('Boutique Pages') returning id");
  shopId = rows[0].id;
  // Ties: five sales in the same second, two of them in the same microsecond
  await owner.query(
    `insert into sales (shop_id, total_fcfa, created_at) values
       ($1, 1, '2026-12-01 10:00:00.000001+00'), ($1, 2, '2026-12-01 10:00:00.000001+00'),
       ($1, 3, '2026-12-01 10:00:00.000002+00'), ($1, 4, '2026-12-01 10:00:00.5+00'), ($1, 5, '2026-12-01 10:00:00.999999+00')`,
    [shopId]
  );
  await owner.query(
    "insert into users (shop_id, role, login, password_hash) select $1, 'cashier', 'pages-' || g || '@jaay.example', 'x' from generate_series(1, 5) g",
    [shopId]
  );
});
afterAll(async () => {
  await owner.query('delete from shops where id = $1', [shopId]);
  await app.close();
  await Promise.all([pool.end(), owner.end()]);
});

const get = (url: string, token = admin) => app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } });

async function walk(path: string, limit: number, operationId: string) {
  const items: { id: string; createdAt?: string }[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const res = await get(`${path}?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    expect(res.statusCode).toBe(200);
    if (pages === 0) await expectContract(res, operationId);
    const body = res.json();
    expect(body.items.length).toBeLessThanOrEqual(limit);
    items.push(...body.items);
    cursor = body.nextCursor;
    pages++;
  } while (cursor);
  return items;
}

describe('sales history', () => {
  test('page by page, every sale comes once, newest first, ties included', async () => {
    const items = await walk('/admin/sales', 1, 'listAdminSales');
    const { rows } = await owner.query<{ n: number }>('select count(*)::int as n from sales');
    expect(items).toHaveLength(rows[0].n);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    const times = items.map((i) => Date.parse(i.createdAt!));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    const mine = items.filter((i) => (i as { shopId?: string }).shopId === shopId);
    expect(mine.map((i) => (i as { totalFcfa?: number }).totalFcfa)).toEqual([5, 4, 3, 2, 1]);
    expect(mine[0]).toMatchObject({ shopName: 'Boutique Pages' });
  });

  test('the last page says there is nothing after it', async () => {
    const res = await get('/admin/sales?limit=200');
    const { rows } = await owner.query<{ n: number }>('select count(*)::int as n from sales');
    if (rows[0].n <= 200) expect(res.json().nextCursor).toBeNull();
    else expect(res.json().nextCursor).toEqual(expect.any(String));
  });

  test('a bad cursor or limit is refused as invalid', async () => {
    for (const query of ['cursor=nope', 'limit=0', 'limit=201', 'limit=abc']) {
      const res = await get(`/admin/sales?${query}`);
      expect(res.statusCode, query).toBe(422);
      await expectContract(res, 'listAdminSales');
    }
  });
});

describe('users', () => {
  test('page by page, every user comes once', async () => {
    const items = await walk('/admin/users', 1, 'listAdminUsers');
    const { rows } = await owner.query<{ n: number }>('select count(*)::int as n from users');
    expect(items).toHaveLength(rows[0].n);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  test('the demo account sees only demo shops: their users and sales, no one else\'s', async () => {
    const { rows } = await owner.query<{ id: string }>("insert into shops (name, demo) values ('Boutique Vitrine', true) returning id");
    const showcase = rows[0].id;
    try {
      await owner.query("insert into sales (shop_id, total_fcfa) values ($1, 7000)", [showcase]);
      await owner.query("insert into users (shop_id, role, login, password_hash) values ($1, 'manager', 'vitrine@jaay.example', 'x')", [showcase]);

      // Other test files add demo shops too: check that every shop seen is a demo one.
      const demoIds = new Set((await owner.query<{ id: string }>('select id from shops where demo')).rows.map((r) => r.id));
      const shops: string[] = (await get('/admin/shops', demo)).json().shops.map((s: { id: string }) => s.id);
      expect(shops).toContain(showcase);
      expect(shops.every((id) => demoIds.has(id))).toBe(true);
      expect((await get(`/admin/shops/${shopId}/modules`, demo)).statusCode).toBe(404);
      expect((await get(`/admin/shops/${showcase}/modules`, demo)).statusCode).toBe(200);
      const users: { login: string; shopId: string }[] = (await get('/admin/users?limit=200', demo)).json().items;
      expect(users.map((u) => u.login)).toContain('vitrine@jaay.example');
      expect(users.every((u) => demoIds.has(u.shopId))).toBe(true);
      const sales: { shopId: string }[] = (await get('/admin/sales?limit=200', demo)).json().items;
      expect(sales.length).toBeGreaterThan(0);
      expect(sales.every((x) => demoIds.has(x.shopId))).toBe(true);

      // The super-admin still sees every shop.
      expect((await get('/admin/shops')).json().shops.map((s: { id: string }) => s.id)).toEqual(expect.arrayContaining([showcase, shopId]));
    } finally {
      await owner.query('delete from shops where id = $1', [showcase]);
    }
  });

  test('the demo account reads the pages, a manager does not', async () => {
    expect((await get('/admin/users', demo)).statusCode).toBe(200);
    const manager = await signToken({ sub: randomUUID(), role: 'manager', shopId });
    const res = await get('/admin/sales', manager);
    expect(res.statusCode).toBe(403);
    await expectContract(res, 'listAdminSales');
  });
});
