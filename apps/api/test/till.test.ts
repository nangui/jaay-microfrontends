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
import { expectContract } from './contract.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';

const owner = new pg.Pool(ownerConfig(TEST_DB));

/** The API on its own pool; options reach Postgres as session settings (e.g. its time zone). */
async function boot(options?: string) {
  const pool = createPool({ ...appConfig(), options });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(createDb(pool))] })
    .overrideProvider(MODULE_EVENTS)
    .useValue({ publish: async () => undefined })
    .compile();
  const app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  await app.init();
  return { app, close: async () => (await app.close(), await pool.end()) };
}

let api: Awaited<ReturnType<typeof boot>>;
beforeAll(async () => {
  api = await boot();
});
afterAll(async () => {
  await api.close();
  await owner.end();
});

const call = (method: 'GET' | 'POST' | 'PATCH', url: string, token: string, payload?: object, headers: Record<string, string> = {}, app = api.app) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}`, ...headers } });
const sell = (token: string, body: object, key: string = randomUUID()) => call('POST', '/till/sales', token, body, { 'idempotency-key': key });
const cart = (...lines: [productId: string, quantity: number][]) => ({ payment: 'cash', items: lines.map(([productId, quantity]) => ({ productId, quantity })) });

async function newShop(name: string) {
  const res = await api.app.inject({ method: 'POST', url: '/auth/signup', payload: { shopName: name, login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' } });
  const { token, user } = res.json();
  const cashier = await signToken({ sub: randomUUID(), role: 'cashier', shopId: user.shopId });
  return { manager: token as string, cashier, shopId: user.shopId as string };
}
async function product(token: string, priceFcfa: number, stock: number): Promise<string> {
  const res = await call('POST', '/catalog/products', token, { name: `Produit ${randomUUID().slice(0, 6)}`, priceFcfa, stock });
  return res.json().id;
}
const stockOf = async (id: string) => (await owner.query('select stock from products where id = $1', [id])).rows[0].stock as number;
const countOf = async (table: 'sales' | 'sale_items', shopId: string) =>
  (await owner.query(`select count(*)::int as n from ${table} where shop_id = $1`, [shopId])).rows[0].n as number;

/**
 * Requests sent at once still reach the database a few milliseconds apart. This holds a product
 * row locked until `waiting` of them wait on a lock inside their transactions, then lets go.
 */
async function together<T>(productId: string, waiting: number, requests: () => Promise<T>[]): Promise<T[]> {
  const blocker = await owner.connect();
  try {
    await blocker.query('begin');
    await blocker.query('select 1 from products where id = $1 for update', [productId]);
    const all = Promise.all(requests());
    let met = false;
    for (let i = 0; i < 300 && !met; i++) {
      const { rows } = await owner.query("select count(*)::int as n from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'", [TEST_DB]);
      met = rows[0].n >= waiting;
      if (!met) await new Promise((r) => setTimeout(r, 10));
    }
    await blocker.query('commit');
    expect(met, 'the requests never met inside the database').toBe(true);
    return await all;
  } finally {
    blocker.release();
  }
}

describe('selling', () => {
  test('the API prices the cart from the catalog, ignores prices sent by the client and takes the stock', async () => {
    const shop = await newShop('Boutique Total');
    const [riz, huile] = [await product(shop.manager, 4500, 10), await product(shop.manager, 1300, 5)];
    const body = { payment: 'cash', items: [{ productId: riz, quantity: 1, priceFcfa: 1 }, { productId: huile, quantity: 2, priceFcfa: 1 }], totalFcfa: 2 };
    const res = await sell(shop.cashier, body);
    expect(res.statusCode).toBe(201);
    await expectContract(res, 'createSale');
    expect(res.json()).toMatchObject({ totalFcfa: 7100, payment: 'cash', customerId: null });
    expect([await stockOf(riz), await stockOf(huile)]).toEqual([9, 3]);
    const { rows } = await owner.query('select product_id, quantity, unit_price_fcfa from sale_items where sale_id = $1 order by unit_price_fcfa', [res.json().id]);
    expect(rows).toEqual([{ product_id: huile, quantity: 2, unit_price_fcfa: 1300 }, { product_id: riz, quantity: 1, unit_price_fcfa: 4500 }]);
  });

  test('a product listed twice is one line with the quantities added', async () => {
    const shop = await newShop('Boutique Doublon');
    const sucre = await product(shop.manager, 800, 3);
    const res = await sell(shop.manager, cart([sucre, 1], [sucre, 2]));
    expect(res.json().totalFcfa).toBe(2400);
    expect(await stockOf(sucre)).toBe(0);
    expect(await countOf('sale_items', shop.shopId)).toBe(1);
  });

  test('the same Idempotency-Key twice records one sale, takes the stock once, and answers the same sale', async () => {
    const shop = await newShop('Boutique Réessayer');
    const the = await product(shop.manager, 600, 5);
    const key = randomUUID();
    const first = await sell(shop.cashier, cart([the, 2]), key);
    const again = await sell(shop.cashier, cart([the, 2]), key);
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    await expectContract(again, 'createSale');
    expect(again.json()).toEqual(first.json());
    expect(await stockOf(the)).toBe(3);
    expect(await countOf('sales', shop.shopId)).toBe(1);
  });

  test('the same key sent five times at once still records one sale', async () => {
    const shop = await newShop('Boutique Rafale');
    const cafe = await product(shop.manager, 1500, 10);
    const key = randomUUID();
    const answers = await together(cafe, 5, () => Array.from({ length: 5 }, () => sell(shop.cashier, cart([cafe, 1]), key)));
    expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(answers.map((r) => r.json().id)).size).toBe(1);
    expect(await stockOf(cafe)).toBe(9);
    expect(await countOf('sales', shop.shopId)).toBe(1);
  });

  test('a key is per shop: another shop using the same key gets its own sale', async () => {
    const [a, b] = [await newShop('Boutique Clé A'), await newShop('Boutique Clé B')];
    const key = randomUUID();
    const [pa, pb] = [await product(a.manager, 100, 1), await product(b.manager, 200, 1)];
    expect((await sell(a.cashier, cart([pa, 1]), key)).statusCode).toBe(201);
    const res = await sell(b.cashier, cart([pb, 1]), key);
    expect(res.statusCode).toBe(201);
    expect(res.json().totalFcfa).toBe(200);
  });

  test('two tills sell the last unit at once: one sale, one 409 out_of_stock, no partial sale', async () => {
    for (let round = 0; round < 5; round++) {
      const shop = await newShop(`Boutique Dernière ${round}`);
      const [lait, pain] = [await product(shop.manager, 2500, 1), await product(shop.manager, 900, 10)];
      const answers = await together(lait, 2, () => [sell(shop.cashier, cart([pain, 1], [lait, 1])), sell(shop.manager, cart([pain, 1], [lait, 1]))]);
      expect(answers.map((r) => r.statusCode).sort()).toEqual([201, 409]);
      const refused = answers.find((r) => r.statusCode === 409)!;
      await expectContract(refused, 'createSale');
      expect(refused.json().error).toMatchObject({ code: 'out_of_stock', productId: lait });
      expect([await stockOf(lait), await stockOf(pain)]).toEqual([0, 9]);
      expect([await countOf('sales', shop.shopId), await countOf('sale_items', shop.shopId)]).toEqual([1, 2]);
    }
  });

  test('a cart with one line short of stock records nothing and leaves every stock as it was', async () => {
    const shop = await newShop('Boutique Rupture');
    const [riz, the] = [await product(shop.manager, 4500, 5), await product(shop.manager, 600, 1)];
    const key = randomUUID();
    const res = await sell(shop.cashier, cart([riz, 2], [the, 2]), key);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.productId).toBe(the);
    expect([await stockOf(riz), await stockOf(the)]).toEqual([5, 1]);
    expect(await countOf('sales', shop.shopId)).toBe(0);
    // The key of a refused cart stays free: the cart, fixed, goes through with it.
    expect((await sell(shop.cashier, cart([riz, 2], [the, 1]), key)).statusCode).toBe(201);
  });

  test("another shop's product is 404, and bad input 422, with nothing written", async () => {
    const [a, b] = [await newShop('Boutique Ici'), await newShop('Boutique Ailleurs')];
    const theirs = await product(b.manager, 100, 5);
    const mine = await product(a.manager, 100, 5);
    const res = await sell(a.cashier, cart([mine, 1], [theirs, 1]));
    expect(res.statusCode).toBe(404);
    await expectContract(res, 'createSale');
    const bad: [object, Record<string, string>][] = [
      [cart([mine, 1]), {}],
      [cart([mine, 1]), { 'idempotency-key': 'not-a-uuid' }],
      [cart(), { 'idempotency-key': randomUUID() }],
      [cart([mine, 0]), { 'idempotency-key': randomUUID() }],
      [cart([mine, 1.5]), { 'idempotency-key': randomUUID() }],
      [cart([mine, 10_001]), { 'idempotency-key': randomUUID() }],
      [cart(['riz', 1]), { 'idempotency-key': randomUUID() }],
      [{ ...cart([mine, 1]), payment: 'credit' }, { 'idempotency-key': randomUUID() }],
      [{ items: cart([mine, 1]).items }, { 'idempotency-key': randomUUID() }],
    ];
    for (const [body, headers] of bad) {
      const r = await call('POST', '/till/sales', a.cashier, body, headers);
      expect(r.statusCode, JSON.stringify([body, headers])).toBe(422);
      await expectContract(r, 'createSale');
    }
    expect([await stockOf(mine), await stockOf(theirs), await countOf('sales', a.shopId)]).toEqual([5, 5, 0]);
  });

  test('a total beyond the contract bound is refused', async () => {
    const shop = await newShop('Boutique Plafond');
    const or = await product(shop.manager, 1_000_000_000, 10);
    expect((await sell(shop.manager, cart([or, 2]))).statusCode).toBe(422);
    expect(await stockOf(or)).toBe(10);
  });

  test('the demo account cannot sell; both routes are refused while the till is inactive', async () => {
    const shop = await newShop('Boutique Sans Caisse');
    const demo = await signToken({ sub: randomUUID(), role: 'demo', shopId: null });
    expect((await sell(demo, cart([randomUUID(), 1]))).statusCode).toBe(403);
    const admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
    expect((await call('PATCH', `/admin/shops/${shop.shopId}/modules/till`, admin, { active: false })).statusCode).toBe(200);
    for (const [res, operationId] of [[await sell(shop.cashier, cart([randomUUID(), 1])), 'createSale'], [await call('GET', '/till/today', shop.cashier), 'getTillToday']] as const) {
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('module_inactive');
      await expectContract(res, operationId);
    }
  });

  test('a till sale shows in the back-office history and the shop figures, as before', async () => {
    const shop = await newShop('Boutique Historique');
    const savon = await product(shop.manager, 400, 9);
    const sale = (await sell(shop.cashier, cart([savon, 3]))).json();
    const admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
    const res = await call('GET', '/admin/sales?limit=5', admin);
    await expectContract(res, 'listAdminSales');
    expect(res.json().items).toContainEqual({ id: sale.id, shopId: shop.shopId, shopName: 'Boutique Historique', totalFcfa: 1200, createdAt: sale.createdAt });
    expect((await call('GET', '/shops/me/stats', shop.manager)).json().sales7d).toBe(1200);
  });
});

describe("the day's sales", () => {
  /** A sale at a local time of the shop's zone, `days` days from today (0 today, -1 yesterday). */
  const saleAt = (shopId: string, totalFcfa: number, days: number, time: string) =>
    owner.query(
      `insert into sales (shop_id, total_fcfa, created_at)
       select $1, $2, (date_trunc('day', now() at time zone s.time_zone) + $3 * interval '1 day' + $4::time) at time zone s.time_zone
       from shops s where s.id = $1`,
      [shopId, totalFcfa, days, time]
    );

  async function aroundMidnight(timeZone: string) {
    const shop = await newShop(`Boutique ${timeZone}`);
    await owner.query('update shops set time_zone = $2 where id = $1', [shop.shopId, timeZone]);
    await saleAt(shop.shopId, 1, -2, '23:59:59'); // the day before yesterday: in neither
    await saleAt(shop.shopId, 10, -1, '00:00:00');
    await saleAt(shop.shopId, 100, -1, '23:50:00');
    await saleAt(shop.shopId, 1_000, 0, '00:00:00');
    await saleAt(shop.shopId, 10_000, 0, '08:00:00');
    await saleAt(shop.shopId, 100_000, 0, '23:50:00');
    return shop;
  }

  const zones = ['Africa/Dakar', 'Asia/Tokyo', 'America/Los_Angeles'];

  test.each(zones)('a sale at 23:50 counts for that day in the shop time zone (%s), the server in UTC', async (zone) => {
    const shop = await aroundMidnight(zone);
    const res = await call('GET', '/till/today', shop.cashier);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'getTillToday');
    expect(res.json()).toEqual({ totalFcfa: 111_000, count: 3, yesterdayTotalFcfa: 110 });
  });

  test('the same with the database session and the process in Asia/Tokyo', async () => {
    const tz = process.env.TZ;
    process.env.TZ = 'Asia/Tokyo';
    const tokyo = await boot('-c TimeZone=Asia/Tokyo');
    try {
      for (const zone of zones) {
        const shop = await aroundMidnight(zone);
        const res = await call('GET', '/till/today', shop.manager, undefined, {}, tokyo.app);
        expect(res.json(), zone).toEqual({ totalFcfa: 111_000, count: 3, yesterdayTotalFcfa: 110 });
      }
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
      await tokyo.close();
    }
  });

  test('a new shop has no sales today; a till sale counts at once', async () => {
    const shop = await newShop('Boutique Vide');
    expect((await call('GET', '/till/today', shop.manager)).json()).toEqual({ totalFcfa: 0, count: 0, yesterdayTotalFcfa: 0 });
    const eau = await product(shop.manager, 350, 4);
    await sell(shop.cashier, cart([eau, 2]));
    expect((await call('GET', '/till/today', shop.cashier)).json()).toMatchObject({ totalFcfa: 700, count: 1 });
  });
});
