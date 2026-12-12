import 'reflect-metadata';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { NestNodeApplication } from '@nestjs/platform-node';
import { createApp } from '../src/app.factory.js';
import { createDb, createPool } from '../src/db/client.js';
import { expectContract } from './contract.js';
import { appConfig } from './support/pg.js';

const pool = createPool(appConfig());
let app: NestNodeApplication;
beforeAll(async () => {
  app = await createApp(createDb(pool));
  await app.init();
});
afterAll(async () => {
  await app.close();
  await pool.end();
});

test('GET /health answers ok, as the contract says', async () => {
  const res = await app.inject({ method: 'GET', url: '/health' });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ status: 'ok' });
  await expectContract(res, 'getHealth');
});

test('an unknown path answers 404', async () => {
  const res = await app.inject({ method: 'GET', url: '/nothing-here' });
  expect(res.statusCode).toBe(404);
});

test('the contract check rejects a body or a status the contract does not allow', async () => {
  await expect(expectContract({ statusCode: 200, body: '{"status":"ko"}' }, 'getHealth')).rejects.toThrow();
  await expect(expectContract({ statusCode: 201, body: '{"status":"ok"}' }, 'getHealth')).rejects.toThrow();
});

test('the web app origin may call the API from the browser; other origins may not', async () => {
  const preflight = (origin: string) =>
    app.inject({
      method: 'OPTIONS',
      url: '/auth/login',
      headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
    });
  const allowed = await preflight(process.env.WEB_URL!);
  expect(allowed.statusCode).toBeLessThan(300);
  expect(allowed.headers['access-control-allow-origin']).toBe(process.env.WEB_URL);
  expect(String(allowed.headers['access-control-allow-headers']).toLowerCase()).toContain('authorization');
  expect((await preflight('https://evil.example')).headers['access-control-allow-origin']).toBeUndefined();
});
