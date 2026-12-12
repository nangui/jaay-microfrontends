import pg from 'pg';
import { afterAll, expect, test, vi } from 'vitest';
import { appConfig } from './support/pg.js';

const app = new pg.Pool(appConfig());
afterAll(() => app.end());

const SHOP_TABLES = ['shops', 'users', 'shop_modules', 'sales', 'ws_presence'];

test('the API connects as a role that cannot bypass row level security', async () => {
  const { rows } = await app.query('select current_user as name, rolbypassrls, rolsuper from pg_roles where rolname = current_user');
  expect(rows).toEqual([{ name: 'jaay_app', rolbypassrls: false, rolsuper: false }]);
});

test('every shop table enforces row level security, even for its owner', async () => {
  const { rows } = await app.query(
    'select relname, relrowsecurity, relforcerowsecurity from pg_class where relname = any($1) order by relname',
    [SHOP_TABLES]
  );
  expect(rows).toEqual(
    [...SHOP_TABLES].sort().map((relname) => ({ relname, relrowsecurity: true, relforcerowsecurity: true }))
  );
});

test('the app role owns no table, so ownership never lifts the policies', async () => {
  const { rows } = await app.query("select count(*)::int as n from pg_tables where schemaname = 'public' and tableowner = current_user");
  expect(rows[0].n).toBe(0);
});

test('a pooled connection cut by the server (restart, idle timeout) does not crash the API', async () => {
  const { createPool } = await import('../src/db/client.js');
  const { ownerConfig, TEST_DB } = await import('./support/pg.js');
  const pool = createPool({ ...appConfig(), max: 1 });
  const owner = new pg.Pool(ownerConfig(TEST_DB));
  const { rows } = await pool.query('select pg_backend_pid() as pid');
  // Without an 'error' listener on the pool, pg rethrows this and the process exits.
  expect(pool.listenerCount('error')).toBeGreaterThan(0);
  await owner.query('select pg_terminate_backend($1)', [rows[0].pid]);
  await new Promise((r) => setTimeout(r, 100));
  expect((await pool.query('select 1 as ok')).rows).toEqual([{ ok: 1 }]);
  await Promise.all([pool.end(), owner.end()]);
});

test('without its database URLs the API stops with a clear message instead of trying localhost', async () => {
  const { createPool, databaseUrl } = await import('../src/db/client.js');
  vi.stubEnv('DATABASE_URL_APP', '');
  vi.stubEnv('DATABASE_URL_APP_UNPOOLED', '');
  try {
    expect(() => createPool()).toThrow(/DATABASE_URL_APP must be set/);
    expect(() => databaseUrl('DATABASE_URL_APP_UNPOOLED')).toThrow(/DATABASE_URL_APP_UNPOOLED must be set/);
  } finally {
    vi.unstubAllEnvs();
  }
});

test('shop_modules keeps no Polar subscription id: the webhooks key on shop and module', async () => {
  const { rows } = await app.query(
    "select column_name from information_schema.columns where table_name = 'shop_modules' and column_name = 'polar_subscription_id'"
  );
  expect(rows).toEqual([]);
});
