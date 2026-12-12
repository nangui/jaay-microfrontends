import 'reflect-metadata';
import { Controller, Get } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { Public } from '../src/auth/roles.js';
import { createDb, createPool } from '../src/db/client.js';
import { ApiError } from '../src/http/api-error.js';
import { ERROR_REPORTER, type ErrorReporter } from '../src/observability/sentry.js';
import { appConfig } from './support/pg.js';

@Public()
@Controller('test-only')
class FailingController {
  @Get('query') async query() { await testDb.execute(sql`select ${'fatou@jaay.example'}::int`); }
  @Get('crash') crash() { throw new Error('database exploded with secret details'); }
  @Get('refused') refused() { throw new ApiError(403, 'forbidden', 'No'); }
}

const pool = createPool(appConfig());
const testDb = createDb(pool);
const reported: unknown[] = [];
let app: NestNodeApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(createDb(pool))], controllers: [FailingController] })
    .overrideProvider(ERROR_REPORTER)
    .useValue({ report: (err) => void reported.push(err) } satisfies ErrorReporter)
    .compile();
  app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  await app.init();
});
afterAll(async () => {
  await app.close();
  await pool.end();
});
beforeEach(() => void (reported.length = 0));

test('an unexpected error answers 500 in the contract shape, without details, and goes to Sentry', async () => {
  const res = await app.inject({ method: 'GET', url: '/test-only/crash' });
  expect(res.statusCode).toBe(500);
  expect(res.json()).toEqual({ error: { code: 'internal', message: 'Internal error' } });
  expect(reported).toHaveLength(1);
  expect((reported[0] as Error).message).toContain('database exploded');
});

test('an expected refusal is not sent to Sentry', async () => {
  const res = await app.inject({ method: 'GET', url: '/test-only/refused' });
  expect(res.statusCode).toBe(403);
  expect(reported).toHaveLength(0);
});

test('every response carries a Server-Timing header, errors and unknown paths included', async () => {
  for (const url of ['/health', '/me', '/nothing-here', '/test-only/crash']) {
    const res = await app.inject({ method: 'GET', url });
    expect(res.headers['server-timing'], url).toMatch(/^app;dur=\d+(\.\d+)?$/);
  }
});

test('a failed query reaches Sentry without its parameters or the values Postgres quotes', async () => {
  const res = await app.inject({ method: 'GET', url: '/test-only/query' });
  expect(res.statusCode).toBe(500);
  expect(reported).toHaveLength(1);
  const err = reported[0] as Error & { cause?: unknown };
  const seen = `${err.message}\n${err.stack}\n${JSON.stringify(err.cause ?? null)}`;
  expect(seen).not.toContain('fatou@jaay.example');
  expect(err.message).toContain('22P02');
  expect(err.message).toContain('select $1::int');
});
