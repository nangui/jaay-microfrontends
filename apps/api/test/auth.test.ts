import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Controller, Get, Post } from '@nestjs/common';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { createApp } from '../src/app.factory.js';
import { normalizeLogin } from '../src/auth/login.js';
import { hashPassword, verifyPassword } from '../src/auth/password.js';
import { Roles, Writes } from '../src/auth/roles.js';
import { signToken } from '../src/auth/token.js';
import { createDb, createPool } from '../src/db/client.js';
import { expectContract } from './contract.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';

const pool = createPool(appConfig());
const db = createDb(pool);
const owner = new pg.Pool(ownerConfig(TEST_DB));
let app: NestNodeApplication;

beforeAll(async () => {
  app = await createApp(db);
  await app.init();
});
afterAll(async () => {
  await app.close();
  await Promise.all([pool.end(), owner.end()]);
});

const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
const me = (token?: string) =>
  app.inject({ method: 'GET', url: '/me', headers: token ? { authorization: `Bearer ${token}` } : {} });

describe('normalizeLogin', () => {
  test('a Senegalese number is found with or without spaces and country code', () => {
    expect(normalizeLogin(' 77 123 45 67 ')).toBe('+221771234567');
    expect(normalizeLogin('+221771234567')).toBe('+221771234567');
    expect(normalizeLogin('00221 77 123 45 67')).toBe('+221771234567');
  });
  test('an e-mail is lower-cased and trimmed', () => {
    expect(normalizeLogin('  Awa.Ndiaye@Example.SN ')).toBe('awa.ndiaye@example.sn');
  });
  test('anything else is not a login', () => {
    expect(normalizeLogin('awa')).toBeNull();
    expect(normalizeLogin('12345')).toBeNull();
  });
});

test('passwords are salted and checked', async () => {
  const [a, b] = await Promise.all([hashPassword('pikine-2026'), hashPassword('pikine-2026')]);
  expect(a).not.toBe(b);
  expect(await verifyPassword('pikine-2026', a)).toBe(true);
  expect(await verifyPassword('pikine-2027', a)).toBe(false);
});

describe('signup and login', () => {
  const phone = '+221771234567';
  let token: string;

  test('signup creates the shop with Caisse and Catalogue & stock active, Crédit client inactive', async () => {
    const res = await post('/auth/signup', { shopName: 'Boutique Fall', login: phone, password: 'pikine-2026' });
    expect(res.statusCode).toBe(201);
    await expectContract(res, 'signup');
    const session = res.json();
    expect(session.user).toMatchObject({ role: 'manager', login: phone, shopName: 'Boutique Fall' });
    token = session.token;

    const { rows } = await owner.query(
      'select module_key, active, position, source from shop_modules where shop_id = $1 order by position',
      [session.user.shopId]
    );
    expect(rows).toEqual([
      { module_key: 'till', active: true, position: 1, source: 'included' },
      { module_key: 'catalog', active: true, position: 2, source: 'included' },
    ]);
  });

  test('the same login, typed differently, is taken', async () => {
    const res = await post('/auth/signup', { shopName: 'Autre', login: '77 123 45 67', password: 'pikine-2026' });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('login_taken');
    await expectContract(res, 'signup');
  });

  test('a signup that breaks the contract rules is refused as invalid', async () => {
    const res = await post('/auth/signup', { shopName: 'X', login: 'awa', password: 'court' });
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('invalid');
    await expectContract(res, 'signup');
  });

  test('login finds the account however the number is typed', async () => {
    const res = await post('/auth/login', { login: ' 77 123 45 67 ', password: 'pikine-2026' });
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'login');
  });

  test('a wrong password or an unknown login gets the same 401', async () => {
    for (const body of [
      { login: phone, password: 'pikine-2027' },
      { login: 'personne@example.sn', password: 'pikine-2026' },
    ]) {
      const res = await post('/auth/login', body);
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('bad_credentials');
      await expectContract(res, 'login');
    }
  });

  test('/me answers with the signed-in user', async () => {
    const res = await me(token);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ role: 'manager', login: phone, shopName: 'Boutique Fall' });
    await expectContract(res, 'getMe');
  });
});

describe('tokens', () => {
  const secret = () => new TextEncoder().encode(process.env.JWT_SECRET);

  test('/me without a token is 401', async () => {
    const res = await me();
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('unauthorized');
    await expectContract(res, 'getMe');
  });

  test('an expired token is 401', async () => {
    const expired = await new SignJWT({ role: 'manager', shopId: randomUUID() })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(randomUUID())
      .setIssuedAt(Math.floor(Date.now() / 1000) - 13 * 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(secret());
    const res = await me(expired);
    expect(res.statusCode).toBe(401);
    await expectContract(res, 'getMe');
  });

  test('a token signed with another secret is 401', async () => {
    const forged = await new SignJWT({ role: 'super_admin', shopId: null })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(randomUUID())
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('not-the-secret-not-the-secret-00'));
    expect((await me(forged)).statusCode).toBe(401);
  });
});

describe('roles', () => {
  @Controller('test-only')
  class ProbeController {
    @Get('read') read() { return { ok: true }; }
    @Post('write') @Writes() write() { return { ok: true }; }
    @Post('untagged') untagged() { return { ok: true }; }
    @Get('admin') @Roles('super_admin') admin() { return { ok: true }; }
  }

  let probe: NestNodeApplication;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(db)], controllers: [ProbeController] }).compile();
    probe = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
    await probe.init();
  });
  afterAll(() => probe.close());

  const call = async (method: 'GET' | 'POST', url: string, role: 'demo' | 'manager') => {
    const token = await signToken({ sub: randomUUID(), role, shopId: role === 'demo' ? null : randomUUID() });
    return probe.inject({ method, url, headers: { authorization: `Bearer ${token}` } });
  };

  test('the demo account reads but never writes', async () => {
    expect((await call('GET', '/test-only/read', 'demo')).statusCode).toBe(200);
    const res = await call('POST', '/test-only/write', 'demo');
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: { code: 'read_only', message: expect.any(String) } });
  });

  test('the demo account cannot write even where a route forgot @Writes', async () => {
    const res = await call('POST', '/test-only/untagged', 'demo');
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('read_only');
  });

  test('a manager is refused a super-admin route', async () => {
    const res = await call('GET', '/test-only/admin', 'manager');
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('forbidden');
  });
});

describe('attempt limits', () => {
  const email = () => `${randomUUID()}@jaay.example`;
  const signup = (login: string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/auth/signup', payload: { shopName: 'Boutique', login, password: 'pikine-2026' }, headers });
  const login = (login: string, password: string, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/auth/login', payload: { login, password }, headers });

  test('ten wrong passwords lock the account for a while, even with the right one; others still sign in', async () => {
    const victim = email();
    const other = email();
    await signup(victim);
    await signup(other);
    for (let i = 0; i < 10; i++) expect((await login(victim, `wrong-${i}-pass`)).statusCode).toBe(401);
    const locked = await login(victim, 'pikine-2026');
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe('too_many_attempts');
    await expectContract(locked, 'login');
    expect((await login(other, 'pikine-2026')).statusCode).toBe(200);
  });

  test('a good password clears the failures of its account', async () => {
    const user = email();
    await signup(user);
    for (let i = 0; i < 9; i++) await login(user, `wrong-${i}-pass`);
    expect((await login(user, 'pikine-2026')).statusCode).toBe(200);
    for (let i = 0; i < 9; i++) expect((await login(user, `wrong-${i}-pass`)).statusCode).toBe(401);
  });

  test('a password longer than 200 characters is refused without being hashed', async () => {
    const res = await login(email(), 'x'.repeat(100_000));
    expect(res.statusCode).toBe(401);
  });

  test('on Vercel, one address may not sign up shops in bulk; another address still can', async () => {
    vi.stubEnv('VERCEL', '1');
    try {
      const from = (ip: string) => ({ 'x-vercel-forwarded-for': ip });
      for (let i = 0; i < 20; i++) expect((await signup(email(), from('203.0.113.7'))).statusCode).toBe(201);
      const refused = await signup(email(), from('203.0.113.7'));
      expect(refused.statusCode).toBe(429);
      await expectContract(refused, 'signup');
      expect((await signup(email(), from('203.0.113.8'))).statusCode).toBe(201);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test('on Vercel, one address guessing many accounts is stopped', async () => {
    vi.stubEnv('VERCEL', '1');
    try {
      const from = { 'x-vercel-forwarded-for': '203.0.113.9' };
      for (let i = 0; i < 100; i++) await login(email(), 'wrong-password', from);
      expect((await login(email(), 'wrong-password', from)).statusCode).toBe(429);
      expect((await login(email(), 'wrong-password', { 'x-vercel-forwarded-for': '203.0.113.10' })).statusCode).toBe(401);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
