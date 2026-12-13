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
import { together, waitingOn } from './support/together.js';

const owner = new pg.Pool(ownerConfig(TEST_DB));
const pool = createPool(appConfig());
let app: NestNodeApplication;
let admin: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(createDb(pool))] })
    .overrideProvider(MODULE_EVENTS)
    .useValue({ publish: async () => undefined })
    .compile();
  app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  await app.init();
  admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
});
afterAll(async () => {
  await app.close();
  await pool.end();
  await owner.end();
});

const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, token: string, payload?: object, headers: Record<string, string> = {}) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}`, ...headers } });
const setCredit = (shopId: string, active: boolean) => call('PATCH', `/admin/shops/${shopId}/modules/credit`, admin, { active });
const repay = (token: string, customerId: string, amountFcfa: unknown, key: string = randomUUID()) =>
  call('POST', `/credit/customers/${customerId}/repayments`, token, { amountFcfa }, { 'idempotency-key': key });

/** A shop with the credit module on, its manager and a cashier, both real users (entries name their author). */
async function newShop(name: string) {
  const res = await app.inject({ method: 'POST', url: '/auth/signup', payload: { shopName: name, login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' } });
  const { token, user } = res.json();
  const { rows } = await owner.query("insert into users (shop_id, role, login, password_hash) values ($1, 'cashier', $2, 'unused') returning id", [user.shopId, `${randomUUID()}@jaay.example`]);
  const cashier = await signToken({ sub: rows[0].id, role: 'cashier', shopId: user.shopId });
  expect((await setCredit(user.shopId, true)).statusCode).toBe(200);
  return { manager: token as string, managerId: user.id as string, cashier, cashierId: rows[0].id as string, shopId: user.shopId as string };
}
async function customer(token: string, name: string, phone?: string): Promise<string> {
  const res = await call('POST', '/credit/customers', token, { name, phone });
  expect(res.statusCode).toBe(201);
  return res.json().customerId;
}
/** A purchase written straight to the ledger, as a sale on credit does. */
const purchase = (shopId: string, customerId: string, amountFcfa: number, at = 'now()') =>
  owner.query(`insert into credit_entries (shop_id, customer_id, kind, amount_fcfa, created_at) values ($1, $2, 'purchase', $3, ${at})`, [shopId, customerId, amountFcfa]);
const lockCustomer = (id: string): [string, unknown[]] => ['select 1 from customers where id = $1 for update', [id]];
const entriesOf = async (customerId: string) =>
  (await owner.query('select count(*)::int as n from credit_entries where customer_id = $1', [customerId])).rows[0].n as number;

describe('the ledger', () => {
  test('a new customer owes nothing; the cashier can add one from the till', async () => {
    const shop = await newShop('Boutique Carnet');
    const res = await call('POST', '/credit/customers', shop.cashier, { name: '  Fatou Diop ', phone: ' +221 77 000 00 00 ' });
    expect(res.statusCode).toBe(201);
    await expectContract(res, 'createCustomer');
    expect(res.json()).toEqual({ customerId: expect.any(String), name: 'Fatou Diop', phone: '+221 77 000 00 00', balanceFcfa: 0, lastEntryAt: null });
    expect((await call('POST', '/credit/customers', shop.manager, { name: 'Awa', phone: '  ' })).json().phone).toBeNull();
  });

  test('bad customers are refused with 422', async () => {
    const shop = await newShop('Boutique Refus');
    for (const body of [{}, { name: '   ' }, { name: 'x'.repeat(81) }, { name: 'Awa', phone: 'x'.repeat(31) }, { name: 'Awa', phone: 7 }, { name: 3 }]) {
      const res = await call('POST', '/credit/customers', shop.manager, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(422);
      await expectContract(res, 'createCustomer');
    }
  });

  test('a balance is the sum of its entries; accounts come largest balance first, with the total owed', async () => {
    const shop = await newShop('Boutique Soldes');
    const [fatou, moussa, awa] = [await customer(shop.manager, 'Fatou Diop'), await customer(shop.manager, 'Moussa Sarr'), await customer(shop.manager, 'Awa Ba')];
    await purchase(shop.shopId, fatou, 12_500, "now() - interval '2 days'");
    await purchase(shop.shopId, moussa, 10_000, "now() - interval '6 days'");
    expect((await repay(shop.cashier, moussa, 5_000)).statusCode).toBe(201);
    await purchase(shop.shopId, moussa, 8_550);
    const res = await call('GET', '/credit/accounts', shop.cashier);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'listCreditAccounts');
    const { accounts, totalFcfa } = res.json();
    expect(accounts.map((a: { name: string; balanceFcfa: number }) => [a.name, a.balanceFcfa])).toEqual([
      ['Moussa Sarr', 13_550],
      ['Fatou Diop', 12_500],
      ['Awa Ba', 0],
    ]);
    expect(totalFcfa).toBe(26_050);
    expect(accounts[2]).toMatchObject({ customerId: awa, lastEntryAt: null });
    expect(Date.parse(accounts[0].lastEntryAt)).toBeGreaterThan(Date.parse(accounts[1].lastEntryAt));
  });

  test("a customer's entries come most recent first", async () => {
    const shop = await newShop('Boutique Cahier');
    const moussa = await customer(shop.manager, 'Moussa Sarr');
    await purchase(shop.shopId, moussa, 10_000, "now() - interval '1 day'");
    const repaid = (await repay(shop.manager, moussa, 4_000)).json();
    const res = await call('GET', `/credit/customers/${moussa}/entries`, shop.cashier);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'listCreditEntries');
    expect(res.json().entries).toEqual([
      { id: repaid.id, kind: 'repayment', amountFcfa: 4_000, saleId: null, createdBy: shop.managerId, createdAt: repaid.createdAt },
      { id: expect.any(String), kind: 'purchase', amountFcfa: 10_000, saleId: null, createdBy: null, createdAt: expect.any(String) },
    ]);
  });

  test('a repayment beyond the balance is 422 exceeds_balance, and bad amounts 422 invalid, with nothing written', async () => {
    const shop = await newShop('Boutique Plafond Carnet');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    await purchase(shop.shopId, fatou, 3_000);
    const res = await repay(shop.cashier, fatou, 3_001);
    expect(res.statusCode).toBe(422);
    await expectContract(res, 'createRepayment');
    expect(res.json().error.code).toBe('exceeds_balance');
    for (const amount of [0, -5, 1.5, '100', 1_000_000_001]) {
      const r = await repay(shop.cashier, fatou, amount);
      expect([r.statusCode, r.json().error.code], String(amount)).toEqual([422, 'invalid']);
    }
    for (const headers of [{}, { 'idempotency-key': 'not-a-uuid' }]) {
      expect((await call('POST', `/credit/customers/${fatou}/repayments`, shop.cashier, { amountFcfa: 1 }, headers)).statusCode).toBe(422);
    }
    expect(await entriesOf(fatou)).toBe(1);
    expect((await repay(shop.cashier, fatou, 3_000)).statusCode).toBe(201);
  });

  test('the same Idempotency-Key twice records one repayment and answers the same entry', async () => {
    const shop = await newShop('Boutique Rembourse');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    await purchase(shop.shopId, fatou, 5_000);
    const key = randomUUID();
    const first = await repay(shop.cashier, fatou, 2_000, key);
    const again = await repay(shop.cashier, fatou, 2_000, key);
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    await expectContract(again, 'createRepayment');
    expect(again.json()).toEqual(first.json());
    expect(await entriesOf(fatou)).toBe(2);
  });

  test('two repayments at once that together exceed the balance: one passes, the other is refused', async () => {
    const shop = await newShop('Boutique Deux Caisses');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    await purchase(shop.shopId, fatou, 5_000);
    const answers = await together(owner, lockCustomer(fatou), 2, () => [repay(shop.cashier, fatou, 3_000), repay(shop.manager, fatou, 3_000)]);
    expect(answers.map((r) => r.statusCode).sort()).toEqual([201, 422]);
    expect((await call('GET', '/credit/accounts', shop.manager)).json().accounts[0].balanceFcfa).toBe(2_000);
  });

  test('a repayment and a module change at the same time both finish: every writer locks in one order', async () => {
    for (const change of ['toggle', 'reorder'] as const) {
      const shop = await newShop(`Boutique Verrou ${change}`);
      const fatou = await customer(shop.manager, 'Fatou Diop');
      await purchase(shop.shopId, fatou, 5_000);
      // The repayment first, held on its customer; then the admin toggle or the manager's reorder.
      const answers = await together(owner, lockCustomer(fatou), 2, async () => {
        const repaid = repay(shop.cashier, fatou, 1_000);
        expect(await waitingOn(owner, 1)).toBe(true);
        const changed = change === 'toggle' ? setCredit(shop.shopId, false) : call('PUT', '/shops/me/modules/order', shop.manager, { keys: ['credit', 'till', 'catalog'] });
        return [repaid, changed];
      });
      expect(answers.map((r) => r.statusCode), change).toEqual([201, 200]);
      expect(await entriesOf(fatou)).toBe(2);
    }
  });

  test('a repayment sent again after credit was turned off answers the recorded entry; nothing changes', async () => {
    const shop = await newShop('Boutique Rejeu Coupé');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    await purchase(shop.shopId, fatou, 5_000);
    const key = randomUUID();
    const first = await repay(shop.cashier, fatou, 2_000, key);
    expect(first.statusCode).toBe(201);
    expect((await setCredit(shop.shopId, false)).statusCode).toBe(200);
    const again = await repay(shop.cashier, fatou, 2_000, key);
    expect(again.statusCode).toBe(200);
    await expectContract(again, 'createRepayment');
    expect(again.json()).toEqual(first.json());
    expect(await entriesOf(fatou)).toBe(2);
    expect((await setCredit(shop.shopId, true)).statusCode).toBe(200);
    expect((await call('GET', '/credit/accounts', shop.manager)).json().totalFcfa).toBe(3_000);
  });

  test('a key sent again with another amount or customer is 422 idempotency_mismatch, nothing written', async () => {
    const shop = await newShop('Boutique Clé Autre');
    const [fatou, awa] = [await customer(shop.manager, 'Fatou Diop'), await customer(shop.manager, 'Awa Ba')];
    await purchase(shop.shopId, fatou, 5_000);
    await purchase(shop.shopId, awa, 5_000);
    const key = randomUUID();
    expect((await repay(shop.cashier, fatou, 2_000, key)).statusCode).toBe(201);
    for (const [who, amount] of [[fatou, 1_000], [awa, 2_000]] as const) {
      const res = await repay(shop.cashier, who, amount, key);
      expect(res.statusCode).toBe(422);
      await expectContract(res, 'createRepayment');
      expect(res.json().error.code).toBe('idempotency_mismatch');
    }
    expect((await repay(shop.cashier, fatou, 2_000, key)).statusCode).toBe(200);
    expect([await entriesOf(fatou), await entriesOf(awa)]).toEqual([2, 1]);
  });

  test("an entry names its author, whom another shop cannot see", async () => {
    const [a, b] = [await newShop('Boutique Auteur'), await newShop('Boutique Voisine')];
    const fatou = await customer(a.manager, 'Fatou Diop');
    await purchase(a.shopId, fatou, 5_000);
    const res = await repay(a.cashier, fatou, 1_000);
    expect(res.statusCode).toBe(201);
    await expectContract(res, 'createRepayment');
    expect(res.json().createdBy).toBe(a.cashierId);
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query("select set_config('app.shop_id', $1, true)", [b.shopId]);
      const { rows } = await client.query('select count(*)::int as n from credit_entries where created_by = $1', [a.cashierId]);
      expect(rows[0].n).toBe(0);
    } finally {
      await client.query('rollback');
      client.release();
    }
  });

  test("a ledger entry can only name a sale of its own shop, and only for a purchase", async () => {
    const [a, b] = [await newShop('Boutique Lien'), await newShop('Boutique Lien Autre')];
    const fatou = await customer(a.manager, 'Fatou Diop');
    const insertSale = async (shopId: string) =>
      (await owner.query("insert into sales (shop_id, total_fcfa) values ($1, 100) returning id", [shopId])).rows[0].id as string;
    const [theirs, mine] = [await insertSale(b.shopId), await insertSale(a.shopId)];
    const entry = (kind: string, saleId: string) =>
      owner.query('insert into credit_entries (shop_id, customer_id, kind, amount_fcfa, sale_id) values ($1, $2, $3, 100, $4)', [a.shopId, fatou, kind, saleId]);
    await expect(entry('purchase', theirs)).rejects.toMatchObject({ code: '23503' });
    await expect(entry('repayment', mine)).rejects.toMatchObject({ code: '23514' });
    await entry('purchase', mine);
    expect(await entriesOf(fatou)).toBe(1);
  });

  test("another shop's customer is 404 everywhere and never listed", async () => {
    const [a, b] = [await newShop('Boutique Mien'), await newShop('Boutique Sien')];
    const theirs = await customer(b.manager, 'Client de B');
    await purchase(b.shopId, theirs, 7_000);
    for (const [res, operationId] of [
      [await call('GET', `/credit/customers/${theirs}/entries`, a.manager), 'listCreditEntries'],
      [await repay(a.manager, theirs, 1_000), 'createRepayment'],
      [await call('GET', `/credit/customers/not-a-uuid/entries`, a.manager), 'listCreditEntries'],
    ] as const) {
      expect(res.statusCode).toBe(404);
      expect(res.json().error.code).toBe('not_found');
      await expectContract(res, operationId);
    }
    expect((await call('GET', '/credit/accounts', a.manager)).json()).toEqual({ accounts: [], totalFcfa: 0 });
    expect(await entriesOf(theirs)).toBe(1);
  });

  test('every route is refused while the module is inactive; the demo account cannot write', async () => {
    const shop = await newShop('Boutique Éteinte');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    await purchase(shop.shopId, fatou, 1_000);
    expect((await setCredit(shop.shopId, false)).statusCode).toBe(200);
    for (const [res, operationId] of [
      [await call('GET', '/credit/accounts', shop.cashier), 'listCreditAccounts'],
      [await call('POST', '/credit/customers', shop.cashier, { name: 'Awa' }), 'createCustomer'],
      [await call('GET', `/credit/customers/${fatou}/entries`, shop.cashier), 'listCreditEntries'],
      [await repay(shop.cashier, fatou, 500), 'createRepayment'],
    ] as const) {
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('module_inactive');
      await expectContract(res, operationId);
    }
    expect(await entriesOf(fatou)).toBe(1);
    const demo = await signToken({ sub: randomUUID(), role: 'demo', shopId: null });
    expect((await call('POST', '/credit/customers', demo, { name: 'Awa' })).statusCode).toBe(403);
  });
});

describe('sales on credit', () => {
  const product = async (token: string, priceFcfa: number, stock: number): Promise<string> =>
    (await call('POST', '/catalog/products', token, { name: `Produit ${randomUUID().slice(0, 6)}`, priceFcfa, stock })).json().id;
  const onCredit = (token: string, customerId: unknown, lines: [string, number][], key: string = randomUUID(), payment = 'credit') =>
    call('POST', '/till/sales', token, { payment, customerId, items: lines.map(([productId, quantity]) => ({ productId, quantity })) }, { 'idempotency-key': key });
  const stockOf = async (id: string) => (await owner.query('select stock from products where id = $1', [id])).rows[0].stock as number;
  /** Sales and ledger entries of the shop, and the customer's balance as the API reads it. */
  async function written(shop: { shopId: string; manager: string }) {
    const { rows } = await owner.query(
      `select (select count(*)::int from sales where shop_id = $1) as sales, (select count(*)::int from credit_entries where shop_id = $1) as entries`,
      [shop.shopId]
    );
    const accounts = (await call('GET', '/credit/accounts', shop.manager)).json().accounts ?? [];
    return { ...rows[0], owed: accounts.map((a: { balanceFcfa: number }) => a.balanceFcfa) };
  }

  test('a sale on credit records the sale and its purchase entry together; its total adds to the balance', async () => {
    const shop = await newShop('Boutique Ardoise');
    const moussa = await customer(shop.manager, 'Moussa Sarr');
    const [riz, the] = [await product(shop.manager, 4500, 10), await product(shop.manager, 600, 10)];
    const res = await onCredit(shop.cashier, moussa, [[riz, 1], [the, 2]]);
    expect(res.statusCode).toBe(201);
    await expectContract(res, 'createSale');
    expect(res.json()).toMatchObject({ totalFcfa: 5700, payment: 'credit', customerId: moussa });
    const entries = (await call('GET', `/credit/customers/${moussa}/entries`, shop.cashier)).json().entries;
    expect(entries).toEqual([{ id: expect.any(String), kind: 'purchase', amountFcfa: 5700, saleId: res.json().id, createdBy: shop.cashierId, createdAt: expect.any(String) }]);
    expect((await owner.query('select created_by from sales where id = $1', [res.json().id])).rows[0].created_by).toBe(shop.cashierId);
    expect(await written(shop)).toEqual({ sales: 1, entries: 1, owed: [5700] });
    expect([await stockOf(riz), await stockOf(the)]).toEqual([9, 8]);
  });

  test('a credit sale sent again with its key is one sale and one debt', async () => {
    const shop = await newShop('Boutique Ardoise Rejouée');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    const lait = await product(shop.manager, 2500, 10);
    const key = randomUUID();
    const first = await onCredit(shop.cashier, fatou, [[lait, 2]], key);
    const again = await onCredit(shop.cashier, fatou, [[lait, 2]], key);
    expect([first.statusCode, again.statusCode]).toEqual([201, 200]);
    expect(again.json()).toEqual(first.json());
    expect(await written(shop)).toEqual({ sales: 1, entries: 1, owed: [5000] });
    expect(await stockOf(lait)).toBe(8);
  });

  test('a sale key sent again with another cart, payment or customer is 422 idempotency_mismatch', async () => {
    const shop = await newShop('Boutique Panier Autre');
    const [fatou, awa] = [await customer(shop.manager, 'Fatou Diop'), await customer(shop.manager, 'Awa Ba')];
    const [lait, pain] = [await product(shop.manager, 2500, 10), await product(shop.manager, 900, 10)];
    const key = randomUUID();
    expect((await onCredit(shop.cashier, fatou, [[lait, 2], [pain, 1]], key)).statusCode).toBe(201);
    for (const [who, lines, payment] of [
      [fatou, [[lait, 1], [pain, 1]], 'credit'],
      [fatou, [[lait, 2]], 'credit'],
      [awa, [[lait, 2], [pain, 1]], 'credit'],
      [undefined, [[lait, 2], [pain, 1]], 'cash'],
    ] as const) {
      const res = await onCredit(shop.cashier, who, lines as unknown as [string, number][], key, payment);
      expect(res.statusCode, JSON.stringify([who, lines, payment])).toBe(422);
      await expectContract(res, 'createSale');
      expect(res.json().error.code).toBe('idempotency_mismatch');
    }
    // The same cart, lines in another order and a product split in two, is the same sale.
    expect((await onCredit(shop.cashier, fatou, [[pain, 1], [lait, 1], [lait, 1]], key)).statusCode).toBe(200);
    expect(await written(shop)).toEqual({ sales: 1, entries: 1, owed: [5900, 0] });
    expect([await stockOf(lait), await stockOf(pain)]).toEqual([8, 9]);
  });

  test('credit turned off between two requests: 403 module_inactive, nothing written, stock untouched', async () => {
    const shop = await newShop('Boutique Coupée');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    const sucre = await product(shop.manager, 800, 5);
    expect((await setCredit(shop.shopId, false)).statusCode).toBe(200);
    const res = await onCredit(shop.cashier, fatou, [[sucre, 1]]);
    expect(res.statusCode).toBe(403);
    await expectContract(res, 'createSale');
    expect(res.json().error.code).toBe('module_inactive');
    expect((await owner.query('select count(*)::int as n from sales where shop_id = $1', [shop.shopId])).rows[0].n).toBe(0);
    expect(await entriesOf(fatou)).toBe(0);
    expect(await stockOf(sucre)).toBe(5);
    // Cash still sells: only the credit part needs the module.
    expect((await onCredit(shop.cashier, undefined, [[sucre, 1]], randomUUID(), 'cash')).statusCode).toBe(201);
  });

  test('credit turned off while the sale is on its way, after the route guard let it in: refused inside the transaction', async () => {
    const shop = await newShop('Boutique Course');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    const huile = await product(shop.manager, 1300, 5);
    // A deactivation in flight: written, not yet committed. The route guard still reads the module on.
    const blocker = await owner.connect();
    let settled = false;
    try {
      await blocker.query('begin');
      await blocker.query("update shop_modules set active = false where shop_id = $1 and module_key = 'credit'", [shop.shopId]);
      const sale = onCredit(shop.cashier, fatou, [[huile, 1]]).finally(() => (settled = true));
      // Wait until the sale waits on the module's row, or has already answered.
      for (let i = 0; i < 300 && !settled; i++) {
        const { rows } = await owner.query("select count(*)::int as n from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'", [TEST_DB]);
        if (rows[0].n >= 1) break;
        await new Promise((r) => setTimeout(r, 10));
      }
      await blocker.query('commit');
      const res = await sale;
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('module_inactive');
    } finally {
      blocker.release();
    }
    expect((await owner.query('select count(*)::int as n from sales where shop_id = $1', [shop.shopId])).rows[0].n).toBe(0);
    expect(await entriesOf(fatou)).toBe(0);
    expect(await stockOf(huile)).toBe(5);
  });

  test("another shop's customer, or none, is 404 with nothing written; bad payment fields are 422", async () => {
    const [a, b] = [await newShop('Boutique Vend'), await newShop('Boutique Autre')];
    const theirs = await customer(b.manager, 'Client de B');
    const mine = await customer(a.manager, 'Client de A');
    const cafe = await product(a.manager, 1500, 5);
    for (const who of [theirs, randomUUID()]) {
      const res = await onCredit(a.cashier, who, [[cafe, 1]]);
      expect(res.statusCode).toBe(404);
      await expectContract(res, 'createSale');
    }
    for (const [who, payment] of [[undefined, 'credit'], ['not-a-uuid', 'credit'], [mine, 'cash']] as const) {
      const res = await onCredit(a.cashier, who, [[cafe, 1]], randomUUID(), payment);
      expect(res.statusCode, `${payment} ${who}`).toBe(422);
    }
    expect(await written(a)).toEqual({ sales: 0, entries: 0, owed: [0] });
    expect(await entriesOf(theirs)).toBe(0);
    expect(await stockOf(cafe)).toBe(5);
  });

  test('a credit sale short of stock puts nothing on the ledger', async () => {
    const shop = await newShop('Boutique Ardoise Vide');
    const fatou = await customer(shop.manager, 'Fatou Diop');
    const pain = await product(shop.manager, 900, 1);
    expect((await onCredit(shop.cashier, fatou, [[pain, 2]])).statusCode).toBe(409);
    expect(await written(shop)).toEqual({ sales: 0, entries: 0, owed: [0] });
  });
});
