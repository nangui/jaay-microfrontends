// Fresh test database, migrated by the owner, then a login for the app role.
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { APP_ROLE, APP_ROLE_LOCAL_PASSWORD, TEST_DB, ownerConfig } from './pg.js';

export default async function setup(): Promise<void> {
  const admin = new pg.Client(ownerConfig());
  await admin.connect();
  await admin.query(`drop database if exists ${TEST_DB} with (force)`);
  await admin.query(`create database ${TEST_DB}`);
  await admin.end();

  const owner = new pg.Pool(ownerConfig(TEST_DB));
  await migrate(drizzle(owner), { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname });
  await owner.query(`alter role ${APP_ROLE} login password '${APP_ROLE_LOCAL_PASSWORD}'`);
  await owner.end();
}
