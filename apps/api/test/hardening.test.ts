import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestNodeApplication } from '@nestjs/platform-node';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { encodeCursor } from '../src/admin/keyset.js';
import { createApp } from '../src/app.factory.js';
import { signToken } from '../src/auth/token.js';
import { createDb, createPool } from '../src/db/client.js';
import { appConfig } from './support/pg.js';

// Inputs an attacker controls must be refused as 4xx, never reach Postgres as a 500.
const pool = createPool(appConfig());
let app: NestNodeApplication;
let admin: string;

beforeAll(async () => {
  app = await createApp(createDb(pool));
  await app.init();
  admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

const as = (token: string, method: 'GET' | 'POST', url: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });

test('a well-formed but impossible cursor is 422', async () => {
  const cursors = [
    ['/admin/sales', encodeCursor({ at: '2026-13-45T99:99:99.999999', id: '1' })],
    ['/admin/sales', encodeCursor({ at: '2026-12-01T10:00:00.000000', id: '9999999999999999999' })],
    ['/admin/users', encodeCursor({ at: '2026-12-01T10:00:00.000000', id: '-'.repeat(36) })],
  ];
  for (const [path, cursor] of cursors) {
    const res = await as(admin, 'GET', `${path}?cursor=${encodeURIComponent(cursor)}`);
    expect(res.statusCode, `${path} ${cursor}`).toBe(422);
  }
});

test('a NUL character is refused as invalid, never a 500', async () => {
  const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'a\u0000@x.co', password: 'pikine-2026' } });
  expect(login.statusCode).toBe(422);
  const signup = await app.inject({
    method: 'POST', url: '/auth/signup', payload: { shopName: 'Bou\u0000tique', login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' },
  });
  expect(signup.statusCode).toBe(422);
  const manager = (await app.inject({
    method: 'POST', url: '/auth/signup', payload: { shopName: 'Boutique Nul', login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' },
  })).json().token;
  expect((await as(manager, 'POST', '/shops/me/modules/cr%00edit/checkout')).statusCode).toBeLessThan(500);
});

test('a body over the limit is 413', async () => {
  const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'x'.repeat(200_000), password: 'y' } });
  expect(res.statusCode).toBe(413);
  expect(res.json().error.code).toBe('invalid');
});

test('a manager whose shop no longer exists gets 404, not a 500', async () => {
  const orphan = await signToken({ sub: randomUUID(), role: 'manager', shopId: randomUUID() });
  const res = await as(orphan, 'POST', '/shops/me/users', { login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' });
  expect(res.statusCode).toBe(404);
});

test('the API refuses to start on a role that bypasses row level security', async () => {
  const { ownerConfig, TEST_DB } = await import('./support/pg.js');
  const ownerPool = createPool(ownerConfig(TEST_DB));
  try {
    await expect(createApp(createDb(ownerPool))).rejects.toThrow(/bypasses row level security/);
  } finally {
    await ownerPool.end();
  }
});
