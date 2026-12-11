import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { AppModule } from './app.module.js';
import type { ApiOptions } from './api-options.js';
import { sql } from 'drizzle-orm';
import { createDb, createPool, type Db } from './db/client.js';

/**
 * Tenant isolation rests on RLS: refuse to start on a role that is a superuser or can become one
 * that bypasses it (on Neon, a role made in the console belongs to neon_superuser).
 */
async function assertRlsApplies(db: Db): Promise<void> {
  const { rows } = await db.execute<{ unsafe: boolean }>(sql`
    select exists (
      select 1 from pg_roles r where (r.rolbypassrls or r.rolsuper) and pg_has_role(current_user, r.oid, 'member')
    ) as unsafe`);
  if (rows[0]?.unsafe) throw new Error('The database role bypasses row level security: connect the API as jaay_app (DATABASE_URL_APP)');
}

/**
 * The API on Nest's Node adapter; rawBody keeps the bytes the Polar webhook signature covers.
 * The database defaults to the app role's pool (DATABASE_URL_APP); tests pass their own.
 */
export async function createApp(db: Db = createDb(createPool()), options: ApiOptions = {}): Promise<NestNodeApplication> {
  await assertRlsApplies(db);
  const app = await NestFactory.create<NestNodeApplication>(AppModule.forRoot(db, options), new NodeAdapter(), {
    rawBody: true,
    logger: ['error', 'warn'],
  });
  // The web app is served from its own origin (WEB_URL); the token travels in a header, no cookies.
  app.enableCors({
    origin: process.env.WEB_URL ? [process.env.WEB_URL.replace(/\/$/, '')] : false,
    methods: ['GET', 'POST', 'PUT', 'PATCH'],
    allowedHeaders: ['authorization', 'content-type'],
    maxAge: 600,
  });
  return app;
}
