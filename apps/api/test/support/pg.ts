// Local test databases (docker-compose.yml). Config objects, not URLs: no password in a URL.
import type { PoolConfig } from 'pg';

export const TEST_DB = 'jaay_test';
export const APP_ROLE = 'jaay_app';
/** Local-only password given to the app role in the test cluster. */
export const APP_ROLE_LOCAL_PASSWORD = 'jaay-app-local';

const base: PoolConfig = {
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.PGPORT ?? 5433),
};

/** The cluster owner (superuser in Docker), for setup only. */
export const ownerConfig = (database = 'jaay'): PoolConfig => ({
  ...base,
  database,
  user: process.env.PGUSER ?? 'jaay',
  password: process.env.LOCAL_POSTGRES_PASSWORD ?? 'jaay-local',
});

/** The app role, as the API connects. */
export const appConfig = (): PoolConfig => ({ ...base, database: TEST_DB, user: APP_ROLE, password: APP_ROLE_LOCAL_PASSWORD });
