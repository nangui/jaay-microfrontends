// E2E only: a fresh database, migrated and seeded, then the built API on :3000 (POLAR_MODE=fake).
// Local Docker Postgres or the CI service; config objects, never a password in a URL.
import { createRequire } from 'node:module';

const api = new URL('../apps/api/', import.meta.url);
const require = createRequire(new URL('package.json', api));
const pg = require('pg');
const { drizzle } = require('drizzle-orm/node-postgres');
const { migrate } = require('drizzle-orm/node-postgres/migrator');

const DB = 'jaay_e2e';
const base = { host: process.env.PGHOST ?? 'localhost', port: Number(process.env.PGPORT ?? 5433) };
const owner = (database) => ({ ...base, database, user: 'jaay', password: process.env.LOCAL_POSTGRES_PASSWORD ?? 'jaay-local' });
const app = { ...base, database: DB, user: 'jaay_app', password: 'jaay-app-local' };

const admin = new pg.Client(owner('jaay'));
await admin.connect();
await admin.query(`drop database if exists ${DB} with (force)`);
await admin.query(`create database ${DB}`);
await admin.end();
const ownerPool = new pg.Pool(owner(DB));
await migrate(drizzle(ownerPool), { migrationsFolder: new URL('drizzle', api).pathname });
await ownerPool.query(`alter role jaay_app login password '${app.password}'`);
await ownerPool.end();

const { createDb, createPool } = await import(new URL('dist/src/db/client.js', api).href);
const { seed } = await import(new URL('dist/scripts/seed.js', api).href);
const { createApp } = await import(new URL('dist/src/app.factory.js', api).href);

const db = createDb(createPool(app));
await seed(db, {
  salesPerShop: 40_000,
  adminPassword: process.env.E2E_ADMIN_PASSWORD,
  demoPassword: process.env.E2E_DEMO_PASSWORD,
  managerPassword: process.env.E2E_MANAGER_PASSWORD,
  polarCreditProductId: 'prod_e2e_credit',
});
const server = await createApp(db, { relay: app });
await server.listen(3000);
console.log('e2e api on http://localhost:3000');
