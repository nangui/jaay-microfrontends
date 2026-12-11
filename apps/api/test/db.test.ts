import pg from 'pg';
import { afterAll, expect, test } from 'vitest';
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
