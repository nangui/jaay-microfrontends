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
});
afterAll(async () => {
  await app.close();
  await Promise.all([pool.end(), owner.end()]);
});

type Method = 'GET' | 'POST' | 'PATCH';
const call = (method: Method, url: string, token: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });

/** A new shop: its manager's token and a cashier's token. */
async function newShop(name: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/signup',
    payload: { shopName: name, login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' },
  });
  const { token, user } = res.json();
  const cashier = await signToken({ sub: randomUUID(), role: 'cashier', shopId: user.shopId });
  return { manager: token as string, cashier, shopId: user.shopId as string };
}
const create = (token: string, product: object) => call('POST', '/catalog/products', token, product);

describe('catalog', () => {
  test('the manager adds products; the list comes back sorted by name, accents included', async () => {
    const shop = await newShop('Boutique Catalogue');
    for (const name of ['Savon', 'Éponge', 'Riz parfumé 5 kg', 'eau minérale']) {
      const res = await create(shop.manager, { name, priceFcfa: 500, stock: 4, alertAt: 2 });
      expect(res.statusCode).toBe(201);
      await expectContract(res, 'createProduct');
    }
    const res = await call('GET', '/catalog/products', shop.cashier);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'listProducts');
    expect(res.json().products.map((p: { name: string }) => p.name)).toEqual(['eau minérale', 'Éponge', 'Riz parfumé 5 kg', 'Savon']);
  });

  test('a new product starts with no stock and no alert threshold unless given; the name is trimmed', async () => {
    const shop = await newShop('Boutique Défauts');
    const res = await create(shop.manager, { name: '  Sucre  ', priceFcfa: 0 });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ name: 'Sucre', priceFcfa: 0, stock: 0, alertAt: 0 });
  });

  test("a shop never sees another shop's product, not even by its id", async () => {
    const a = await newShop('Boutique A');
    const b = await newShop('Boutique B');
    const { id } = (await create(a.manager, { name: 'Lait', priceFcfa: 300, stock: 10, alertAt: 2 })).json();
    expect((await call('GET', '/catalog/products', b.manager)).json().products).toEqual([]);
    const res = await call('PATCH', `/catalog/products/${id}`, b.manager, { stockDelta: -10 });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('not_found');
    await expectContract(res, 'updateProduct');
    expect((await call('GET', '/catalog/products', a.manager)).json().products[0].stock).toBe(10);
    // Below the API too: row level security hides the row from B's transaction.
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query("select set_config('app.shop_id', $1, true)", [b.shopId]);
      expect((await client.query('select id from products where id = $1', [id])).rows).toEqual([]);
    } finally {
      await client.query('rollback');
      client.release();
    }
  });

  test('the manager renames, reprices, changes the threshold and moves the stock', async () => {
    const shop = await newShop('Boutique Stock');
    const { id } = (await create(shop.manager, { name: 'Huile', priceFcfa: 1200, stock: 5, alertAt: 1 })).json();
    let res = await call('PATCH', `/catalog/products/${id}`, shop.manager, { name: 'Huile 1 L', priceFcfa: 1300, alertAt: 3, stockDelta: 7 });
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'updateProduct');
    expect(res.json()).toEqual({ id, name: 'Huile 1 L', priceFcfa: 1300, stock: 12, alertAt: 3 });
    res = await call('PATCH', `/catalog/products/${id}`, shop.manager, { stockDelta: -12 });
    expect(res.json().stock).toBe(0);
  });

  test('the cashier reads the catalog but cannot change it; the demo account cannot either', async () => {
    const shop = await newShop('Boutique Caisse');
    const { id } = (await create(shop.manager, { name: 'Thé', priceFcfa: 250, stock: 3, alertAt: 1 })).json();
    expect((await call('GET', '/catalog/alerts', shop.cashier)).statusCode).toBe(200);
    for (const res of [
      await create(shop.cashier, { name: 'Café', priceFcfa: 250 }),
      await call('PATCH', `/catalog/products/${id}`, shop.cashier, { stockDelta: 1 }),
    ]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('forbidden');
    }
    const demo = await signToken({ sub: randomUUID(), role: 'demo', shopId: null });
    expect((await create(demo, { name: 'Café', priceFcfa: 250 })).statusCode).toBe(403);
    expect((await call('GET', '/catalog/products', shop.manager)).json().products).toHaveLength(1);
  });

  test('bad input is refused with 422 and changes nothing', async () => {
    const shop = await newShop('Boutique Validation');
    const { id } = (await create(shop.manager, { name: 'Farine', priceFcfa: 700, stock: 2, alertAt: 1 })).json();
    for (const body of [
      { name: '   ', priceFcfa: 100 },
      { name: 'Sel', priceFcfa: -1 },
      { name: 'Sel', priceFcfa: 1.5 },
      { name: 'Sel', priceFcfa: 100, alertAt: -1 },
      { name: 'Sel', priceFcfa: 100, stock: -3 },
      { name: 'x'.repeat(81), priceFcfa: 100 },
      { priceFcfa: 100 },
    ]) {
      const res = await create(shop.manager, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(422);
      expect(res.json().error.code).toBe('invalid');
      await expectContract(res, 'createProduct');
    }
    for (const body of [{ stockDelta: -3 }, { stockDelta: 0.5 }, { name: '' }, { priceFcfa: -5 }, { alertAt: -1 }, {}, { stockDelta: 2_000_000_000 }]) {
      const res = await call('PATCH', `/catalog/products/${id}`, shop.manager, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(422);
      await expectContract(res, 'updateProduct');
    }
    expect((await call('GET', '/catalog/products', shop.manager)).json().products).toEqual([
      { id, name: 'Farine', priceFcfa: 700, stock: 2, alertAt: 1 },
    ]);
    expect((await call('PATCH', '/catalog/products/not-a-uuid', shop.manager, { stockDelta: 1 })).statusCode).toBe(404);
  });

  test('alerts count the products at or below their threshold', async () => {
    const shop = await newShop('Boutique Alertes');
    let res = await call('GET', '/catalog/alerts', shop.manager);
    expect(res.json()).toEqual({ count: 0 });
    await expectContract(res, 'getCatalogAlerts');
    await create(shop.manager, { name: 'Bas', priceFcfa: 100, stock: 1, alertAt: 3 });
    await create(shop.manager, { name: 'Au seuil', priceFcfa: 100, stock: 3, alertAt: 3 });
    await create(shop.manager, { name: 'Plein', priceFcfa: 100, stock: 9, alertAt: 3 });
    res = await call('GET', '/catalog/alerts', shop.cashier);
    expect(res.json()).toEqual({ count: 2 });
  });

  test('every catalog route is refused while the module is inactive', async () => {
    const shop = await newShop('Boutique Sans Catalogue');
    const admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
    expect((await call('PATCH', `/admin/shops/${shop.shopId}/modules/catalog`, admin, { active: false })).statusCode).toBe(200);
    const routes: [Method, string, string][] = [
      ['GET', '/catalog/products', 'listProducts'],
      ['POST', '/catalog/products', 'createProduct'],
      ['PATCH', `/catalog/products/${randomUUID()}`, 'updateProduct'],
      ['GET', '/catalog/alerts', 'getCatalogAlerts'],
    ];
    for (const [method, url, operationId] of routes) {
      const res = await call(method, url, shop.manager, { name: 'Sel', priceFcfa: 100 });
      expect(res.statusCode, url).toBe(403);
      expect(res.json().error.code).toBe('module_inactive');
      await expectContract(res, operationId);
    }
  });
});

test('a new shop keeps its days in Dakar time unless told otherwise', async () => {
  const shop = await newShop('Boutique Fuseau');
  const { rows } = await owner.query('select time_zone from shops where id = $1', [shop.shopId]);
  expect(rows).toEqual([{ time_zone: 'Africa/Dakar' }]);
});
