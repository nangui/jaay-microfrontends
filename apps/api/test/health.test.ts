import 'reflect-metadata';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { NestNodeApplication } from '@nestjs/platform-node';
import { createApp } from '../src/app.factory.js';
import { expectContract } from './contract.js';

let app: NestNodeApplication;
beforeAll(async () => {
  app = await createApp();
  await app.init();
});
afterAll(() => app.close());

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
