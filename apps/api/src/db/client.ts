import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

export type Db = NodePgDatabase<typeof schema>;

/** Nest injection token for the Db. */
export const DB = Symbol('DB');

/** A database URL the API needs. Unset, pg would quietly try 127.0.0.1:5432: say what is missing. */
export function databaseUrl(name: 'DATABASE_URL_APP' | 'DATABASE_URL_APP_UNPOOLED'): string {
  const url = process.env[name];
  if (!url) throw new Error(`${name} must be set: the app role's connection, see .env.example`);
  return url;
}

/** The app role's pool (DATABASE_URL_APP). On Vercel, the pool is handed to attachDatabasePool. */
export function createPool(config: pg.PoolConfig = { connectionString: databaseUrl('DATABASE_URL_APP') }): pg.Pool {
  const pool = new pg.Pool({ max: 10, ...config });
  // An idle connection cut by the server (Neon compute restart, idle timeout) is emitted here;
  // pg rethrows it, and exits the process, when nothing listens. The pool replaces the client.
  pool.on('error', (err) => console.warn(`database connection lost: ${err.message}`));
  // On Vercel (Fluid compute), lets the platform close idle clients before an instance suspends
  if (process.env.VERCEL) attachDatabasePool(pool);
  return pool;
}

export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema });
}
