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

const call = (method: 'GET' | 'POST' | 'PATCH', url: string, token: string, payload?: object, headers: Record<string, string> = {}) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}`, ...headers } });
const setCredit = (shopId: string, active: boolean) => call('PATCH', `/admin/shops/${shopId}/modules/credit`, admin, { active });
const repay = (token: string, customerId: string, amountFcfa: unknown, key: string = randomUUID()) =>
  call('POST', `/credit/customers/${customerId}/repayments`, token, { amountFcfa }, { 'idempotency-key': key });

/** A shop with the credit module on, its manager and a cashier. */
async function newShop(name: string) {
  const res = await app.inject({ method: 'POST', url: '/auth/signup', payload: { shopName: name, login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' } });
  const { token, user } = res.json();
  const cashier = await signToken({ sub: randomUUID(), role: 'cashier', shopId: user.shopId });
  expect((await setCredit(user.shopId, true)).statusCode).toBe(200);
  return { manager: token as string, cashier, shopId: user.shopId as string };
}
async function customer(token: string, name: string, phone?: string): Promise<string> {
  const res = await call('POST', '/credit/customers', token, { name, phone });
  expect(res.statusCode).toBe(201);
  return res.json().customerId;
}
/** A purchase written straight to the ledger, as a sale on credit does. */
const purchase = (shopId: string, customerId: string, amountFcfa: number, at = 'now()') =>
  owner.query(`insert into credit_entries (shop_id, customer_id, kind, amount_fcfa, created_at) values ($1, $2, 'purchase', $3, ${at})`, [shopId, customerId, amountFcfa]);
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
      { id: repaid.id, kind: 'repayment', amountFcfa: 4_000, saleId: null, createdAt: repaid.createdAt },
      { id: expect.any(String), kind: 'purchase', amountFcfa: 10_000, saleId: null, createdAt: expect.any(String) },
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
    // Hold the customer row until both repayments wait on it, then let go.
    const blocker = await owner.connect();
    try {
      await blocker.query('begin');
      await blocker.query('select 1 from customers where id = $1 for update', [fatou]);
      const both = Promise.all([repay(shop.cashier, fatou, 3_000), repay(shop.manager, fatou, 3_000)]);
      let met = false;
      for (let i = 0; i < 300 && !met; i++) {
        const { rows } = await owner.query("select count(*)::int as n from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'", [TEST_DB]);
        met = rows[0].n >= 2;
        if (!met) await new Promise((r) => setTimeout(r, 10));
      }
      await blocker.query('commit');
      expect(met, 'the repayments never met inside the database').toBe(true);
      const answers = await both;
      expect(answers.map((r) => r.statusCode).sort()).toEqual([201, 422]);
    } finally {
      blocker.release();
    }
    expect((await call('GET', '/credit/accounts', shop.manager)).json().accounts[0].balanceFcfa).toBe(2_000);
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
