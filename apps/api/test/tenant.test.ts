import { inArray } from 'drizzle-orm';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createDb, createPool } from '../src/db/client.js';
import { sales } from '../src/db/schema.js';
import { withPlatform, withShop } from '../src/db/tenant.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';

// One connection, so a context that leaked out of a transaction would show up in the next query.
const pool = createPool({ ...appConfig(), max: 1 });
const db = createDb(pool);
const owner = new pg.Pool(ownerConfig(TEST_DB));
let shopA: string;
let shopB: string;

beforeAll(async () => {
  const { rows } = await owner.query<{ id: string }>("insert into shops (name) values ('A'), ('B') returning id");
  [shopA, shopB] = rows.map((r) => r.id);
  await owner.query('insert into sales (shop_id, total_fcfa) values ($1, 1000), ($2, 2000)', [shopA, shopB]);
});

afterAll(async () => {
  await owner.query('delete from shops where id = any($1)', [[shopA, shopB]]);
  await Promise.all([pool.end(), owner.end()]);
});

const totals = (rows: { totalFcfa: number }[]) => rows.map((r) => r.totalFcfa).sort();

test('withShop only sees the rows of its shop', async () => {
  const rows = await withShop(db, shopA, (tx) => tx.select().from(sales));
  expect(totals(rows)).toEqual([1000]);
});

test('a query outside withShop sees no shop rows', async () => {
  await withShop(db, shopA, (tx) => tx.select().from(sales));
  expect(await db.select().from(sales)).toEqual([]);
});

test('withShop cannot write a row for another shop', async () => {
  // Drizzle wraps the driver error; the Postgres error is its cause.
  await expect(withShop(db, shopA, (tx) => tx.insert(sales).values({ shopId: shopB, totalFcfa: 5 }))).rejects.toMatchObject({
    cause: { code: '42501', message: expect.stringMatching(/row-level security policy for table "sales"/) },
  });
});

test('withPlatform sees every shop, and the platform flag does not outlive it', async () => {
  const rows = await withPlatform(db, (tx) => tx.select().from(sales).where(inArray(sales.shopId, [shopA, shopB])));
  expect(totals(rows)).toEqual([1000, 2000]);
  expect(await db.select().from(sales)).toEqual([]);
});

test('withShop refuses a shop id that is not a uuid, before touching the database', async () => {
  await expect(withShop(db, '', (tx) => tx.select().from(sales))).rejects.toThrow(/shop id/);
  await expect(withShop(db, "x' or '1'='1", (tx) => tx.select().from(sales))).rejects.toThrow(/shop id/);
});
