import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { signToken } from '../src/auth/token.js';
import { createDb, createPool } from '../src/db/client.js';
import { MODULE_EVENTS, type ModuleEvents } from '../src/modules/module-events.js';
import { expectContract } from './contract.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';

const pool = createPool(appConfig());
const db = createDb(pool);
const owner = new pg.Pool(ownerConfig(TEST_DB));
const published: Parameters<ModuleEvents['publish']>[0][] = [];
const events: ModuleEvents = { publish: async (msg) => void published.push(msg) };
let app: NestNodeApplication;
let admin: string;
let demo: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(db)] })
    .overrideProvider(MODULE_EVENTS)
    .useValue(events)
    .compile();
  app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  await app.init();
  admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
  demo = await signToken({ sub: randomUUID(), role: 'demo', shopId: null });
});
afterAll(async () => {
  await app.close();
  await Promise.all([pool.end(), owner.end()]);
});
beforeEach(() => void (published.length = 0));

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';
const call = (method: Method, url: string, token: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });

async function newShop(name: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/signup',
    payload: { shopName: name, login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' },
  });
  const { token, user } = res.json();
  return { token: token as string, shopId: user.shopId as string };
}
const order = (res: { json(): { modules: { key: string; active: boolean; position: number }[] } }) =>
  res.json().modules.map((m) => `${m.position}:${m.key}:${m.active ? 'on' : 'off'}`);

describe('module registry', () => {
  test('the credit module is refused until the super-admin activates it', async () => {
    const shop = await newShop('Boutique Diop');
    let res = await call('GET', '/credit/accounts', shop.token);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('module_inactive');
    await expectContract(res, 'listCreditAccounts');

    res = await call('PATCH', `/admin/shops/${shop.shopId}/modules/credit`, admin, { active: true });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ key: 'credit', active: true, position: 3, source: 'admin', priceFcfa: 5000 });
    await expectContract(res, 'setAdminShopModule');
    expect(published).toHaveLength(1);
    expect(published[0]).toMatchObject({ v: 1, type: 'modules.changed', shopId: shop.shopId });

    res = await call('GET', '/credit/accounts', shop.token);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'listCreditAccounts');
  });

  test('a change that changes nothing publishes nothing', async () => {
    const shop = await newShop('Boutique Sow');
    await call('PATCH', `/admin/shops/${shop.shopId}/modules/credit`, admin, { active: true });
    await call('PATCH', `/admin/shops/${shop.shopId}/modules/credit`, admin, { active: true });
    expect(published).toHaveLength(1);
  });

  test('the shop lists its modules in app order, inactive ones last', async () => {
    const shop = await newShop('Boutique Faye');
    const res = await call('GET', '/shops/me/modules', shop.token);
    expect(res.statusCode).toBe(200);
    expect(order(res)).toEqual(['1:till:on', '2:catalog:on', '3:credit:off']);
    await expectContract(res, 'listShopModules');
  });

  test('an activated module arrives in last position', async () => {
    const shop = await newShop('Boutique Gaye');
    await call('PUT', '/shops/me/modules/order', shop.token, { keys: ['catalog', 'till', 'credit'] });
    await call('PATCH', `/admin/shops/${shop.shopId}/modules/credit`, admin, { active: true });
    expect(order(await call('GET', '/shops/me/modules', shop.token))).toEqual(['1:catalog:on', '2:till:on', '3:credit:on']);
  });

  test('the manager reorders the modules; the new order is published', async () => {
    const shop = await newShop('Boutique Kane');
    const res = await call('PUT', '/shops/me/modules/order', shop.token, { keys: ['catalog', 'till', 'credit'] });
    expect(res.statusCode).toBe(200);
    expect(order(res)).toEqual(['1:catalog:on', '2:till:on', '3:credit:off']);
    await expectContract(res, 'reorderShopModules');
    expect(published).toHaveLength(1);
  });

  test('an order with missing, unknown or repeated keys, or an inactive module first, is refused', async () => {
    const shop = await newShop('Boutique Mbaye');
    for (const keys of [['till', 'catalog'], ['till', 'catalog', 'credit', 'loyalty'], ['till', 'till', 'catalog'], ['credit', 'till', 'catalog'], 'till']) {
      const res = await call('PUT', '/shops/me/modules/order', shop.token, { keys });
      expect(res.statusCode, JSON.stringify(keys)).toBe(422);
      await expectContract(res, 'reorderShopModules');
    }
    expect(published).toHaveLength(0);
  });
});

describe('roles', () => {
  test('Ventes 7 j is the FCFA total of the last 7 days, older sales left out', async () => {
    const shop = await newShop('Boutique Total');
    await owner.query(
      `insert into sales (shop_id, total_fcfa, created_at) values ($1, 1500, now()), ($1, 2500, now() - interval '6 days'), ($1, 9000, now() - interval '8 days')`,
      [shop.shopId]
    );
    const res = await call('GET', '/admin/shops', admin);
    expect(res.json().shops).toContainEqual(expect.objectContaining({ id: shop.shopId, sales7d: 4000 }));
    const stats = await call('GET', '/shops/me/stats', shop.token);
    expect(stats.json().sales7d).toBe(4000);
  });

  test('the demo account reads the back office but cannot switch a module', async () => {
    const shop = await newShop('Boutique Thiam');
    await owner.query('update shops set demo = true where id = $1', [shop.shopId]);
    let res = await call('GET', '/admin/shops', demo);
    expect(res.statusCode).toBe(200);
    expect(res.json().shops).toContainEqual(expect.objectContaining({ id: shop.shopId, name: 'Boutique Thiam', sales7d: 0 }));
    await expectContract(res, 'listAdminShops');

    res = await call('GET', `/admin/shops/${shop.shopId}/modules`, demo);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'listAdminShopModules');

    res = await call('PATCH', `/admin/shops/${shop.shopId}/modules/credit`, demo, { active: true });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('read_only');
    await expectContract(res, 'setAdminShopModule');
    expect(published).toHaveLength(0);
  });

  test('an unknown shop or module is 404, a bad body 422', async () => {
    const shop = await newShop('Boutique Ba');
    for (const url of [`/admin/shops/${randomUUID()}/modules/credit`, '/admin/shops/not-a-uuid/modules/credit', `/admin/shops/${shop.shopId}/modules/loyalty`]) {
      const res = await call('PATCH', url, admin, { active: true });
      expect(res.statusCode, url).toBe(404);
      await expectContract(res, 'setAdminShopModule');
    }
    const res = await call('PATCH', `/admin/shops/${shop.shopId}/modules/credit`, admin, { active: 'yes' });
    expect(res.statusCode).toBe(422);
    await expectContract(res, 'setAdminShopModule');
  });

  test('a manager creates a cashier, who can neither reorder nor reach the back office', async () => {
    const shop = await newShop('Boutique Ndour');
    const login = `${randomUUID()}@jaay.example`;
    let res = await call('POST', '/shops/me/users', shop.token, { login, password: 'caisse-2026' });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ role: 'cashier', shopId: shop.shopId, login });
    await expectContract(res, 'createShopCashier');

    res = await call('POST', '/shops/me/users', shop.token, { login, password: 'caisse-2026' });
    expect(res.statusCode).toBe(409);
    await expectContract(res, 'createShopCashier');

    res = await call('GET', '/shops/me/users', shop.token);
    expect(res.json().users.map((u: { role: string }) => u.role).sort()).toEqual(['cashier', 'manager']);
    await expectContract(res, 'listShopUsers');

    const cashier = (await app.inject({ method: 'POST', url: '/auth/login', payload: { login, password: 'caisse-2026' } })).json().token;
    res = await call('PUT', '/shops/me/modules/order', cashier, { keys: ['catalog', 'till', 'credit'] });
    expect(res.statusCode).toBe(403);
    await expectContract(res, 'reorderShopModules');
    expect((await call('GET', '/shops/me/modules', cashier)).statusCode).toBe(200);
  });

  test('a manager is refused the back office', async () => {
    const shop = await newShop('Boutique Cissé');
    const res = await call('GET', '/admin/shops', shop.token);
    expect(res.statusCode).toBe(403);
    await expectContract(res, 'listAdminShops');
  });
});

describe('seed', () => {
  test('creates the demo shops, sales and platform accounts once, even when run twice', async () => {
    const { seed } = await import('../scripts/seed.js');
    const options = { salesPerShop: 50, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' };
    await seed(db, options);
    await seed(db, options);
    const { rows } = await owner.query(`
      select (select count(*)::int from shops where name in ('Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché')) as shops,
             (select count(*)::int from sales s join shops p on p.id = s.shop_id where p.name = 'Épicerie Sarr') as sales,
             (select count(*)::int from shops where demo and name in ('Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché')) as demo,
             (select count(*)::int from users where role in ('super_admin', 'demo')) as platform`);
    expect(rows[0]).toEqual({ shops: 3, sales: 50, demo: 3, platform: 2 });
    const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'demo@jaay.example', password: 'demo-local-only' } });
    expect(login.json().user.role).toBe('demo');
  });

  test('each demo shop gets its catalog once, also when it was seeded before products existed', async () => {
    const { seed } = await import('../scripts/seed.js');
    const options = { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' };
    await seed(db, options);
    await owner.query("delete from products where shop_id in (select id from shops where demo and name = 'Épicerie Sarr')");
    await seed(db, options);
    await seed(db, options);
    const { rows } = await owner.query(`
      select s.name, count(p.id)::int as n, count(p.id) filter (where p.stock <= p.alert_at)::int as alerts
      from shops s left join products p on p.shop_id = s.id
      where s.demo and s.name in ('Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché') group by s.name order by s.name`);
    expect(rows.map((r) => r.n)).toEqual([10, 10, 10]);
    expect(rows.every((r) => r.alerts >= 1)).toBe(true);
  });

  test("Boutique Ndiaye gets the mockup's two customers on credit once, as before the demo's sale, also on a database seeded before the ledger", async () => {
    const { seed } = await import('../scripts/seed.js');
    const options = { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' };
    await seed(db, options);
    await owner.query("delete from customers where shop_id in (select id from shops where demo and name = 'Boutique Ndiaye')");
    await seed(db, options);
    await seed(db, options);
    const { rows } = await owner.query(`
      select s.name as shop, c.name, sum(case when e.kind = 'purchase' then e.amount_fcfa else -e.amount_fcfa end)::int as owed,
        string_agg(e.kind || ' ' || e.amount_fcfa, ', ' order by e.created_at) as entries
      from customers c join shops s on s.id = c.shop_id join credit_entries e on e.customer_id = c.id
      where s.demo group by s.name, c.name order by c.name`);
    // 17 500 in all: the demo's sale on credit to Moussa Sarr comes on top, live.
    expect(rows).toEqual([
      { shop: 'Boutique Ndiaye', name: 'Fatou Diop', owed: 12_500, entries: 'purchase 12500' },
      { shop: 'Boutique Ndiaye', name: 'Moussa Sarr', owed: 5_000, entries: 'purchase 10000, repayment 5000' },
    ]);
  });

  test('a shop named like a demo shop is not one: the seed finds its shops by the demo flag', async () => {
    const { seed } = await import('../scripts/seed.js');
    // A database seeded before the demo flag existed: same names, demo still false, no manager yet.
    await owner.query("delete from users where login = 'gerant.ndiaye@jaay.example'");
    await owner.query("update shops set demo = false where name in ('Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché')");
    await seed(db, { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' });
    const { rows } = await owner.query("select count(*)::int as n from shops where demo and name in ('Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché')");
    expect(rows[0].n).toBe(3);
  });

  test('running the seed again changes the platform passwords; a short one is refused', async () => {
    const { seed } = await import('../scripts/seed.js');
    await seed(db, { salesPerShop: 5, adminPassword: 'admin-rotated-2026', demoPassword: 'demo-rotated-2026', managerPassword: 'gerant-local-only' });
    const login = (password: string) => app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'admin@jaay.example', password } });
    expect((await login('admin-rotated-2026')).statusCode).toBe(200);
    expect((await login('admin-local-only')).statusCode).toBe(401);
    await expect(seed(db, { salesPerShop: 5, adminPassword: 'short', demoPassword: 'demo-rotated-2026', managerPassword: 'gerant-local-only' })).rejects.toThrow(/12 characters/);
  });

  test('the seed stops when a platform login belongs to someone else', async () => {
    const { seed } = await import('../scripts/seed.js');
    const shop = await newShop('Boutique Squatteuse');
    await owner.query("update users set role = 'manager', shop_id = $1 where login = 'demo@jaay.example'", [shop.shopId]);
    try {
      await expect(seed(db, { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' })).rejects.toThrow(/demo@jaay.example/);
    } finally {
      await owner.query("update users set role = 'demo', shop_id = null where login = 'demo@jaay.example'");
    }
  });

  test("Boutique Ndiaye's manager signs in to the demo shop, once, and a new run sets the password", async () => {
    const { seed } = await import('../scripts/seed.js');
    const options = { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only' };
    await seed(db, { ...options, managerPassword: 'gerant-first-2026' });
    await seed(db, { ...options, managerPassword: 'gerant-local-only' });
    const { rows } = await owner.query(`
      select u.role, s.name, s.demo from users u join shops s on s.id = u.shop_id where u.login = 'gerant.ndiaye@jaay.example'`);
    expect(rows).toEqual([{ role: 'manager', name: 'Boutique Ndiaye', demo: true }]);
    const login = (password: string) => app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'gerant.ndiaye@jaay.example', password } });
    expect((await login('gerant-first-2026')).statusCode).toBe(401);
    const res = await login('gerant-local-only');
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ role: 'manager', shopName: 'Boutique Ndiaye' });
    const catalog = await call('GET', '/catalog/products', res.json().token);
    expect(catalog.statusCode).toBe(200);
    expect(catalog.json().products).toHaveLength(10);
  });

  test('the seed needs a manager password of 12 characters', async () => {
    const { seed } = await import('../scripts/seed.js');
    const options = { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only' };
    await expect(seed(db, { ...options, managerPassword: 'short' })).rejects.toThrow(/12 characters/);
    await expect(seed(db, options as never)).rejects.toThrow(/12 characters/);
  });

  test("the seed stops when the manager's login is in another shop or has another role", async () => {
    const { seed } = await import('../scripts/seed.js');
    const options = { salesPerShop: 5, adminPassword: 'admin-local-only', demoPassword: 'demo-local-only', managerPassword: 'gerant-local-only' };
    await seed(db, options);
    const shop = await newShop('Boutique Voisine');
    const restore = "update users set role = 'manager', shop_id = (select id from shops where demo and name = 'Boutique Ndiaye') where login = 'gerant.ndiaye@jaay.example'";
    try {
      await owner.query("update users set shop_id = $1 where login = 'gerant.ndiaye@jaay.example'", [shop.shopId]);
      await expect(seed(db, options)).rejects.toThrow(/gerant.ndiaye@jaay.example/);
      await owner.query(restore);
      await owner.query("update users set role = 'cashier' where login = 'gerant.ndiaye@jaay.example'");
      await expect(seed(db, options)).rejects.toThrow(/gerant.ndiaye@jaay.example/);
    } finally {
      await owner.query(restore);
    }
  });
});
