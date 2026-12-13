import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { Controller, Get, Post } from '@nestjs/common';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AuthService } from '../src/auth/auth.service.js';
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
    expect(res.json().error.code).toBe('token_expired');
    await expectContract(res, 'getMe');
  });

  test('an access token lives 15 minutes, and the session says when it ends', async () => {
    const res = await post('/auth/signup', { shopName: 'Boutique Quart', login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' });
    const { token, expiresAt } = res.json();
    const { iat, exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    expect(exp - iat).toBe(15 * 60);
    expect(new Date(expiresAt).getTime()).toBe(exp * 1000);
  });

  test('a token without an expiry is 401, even for a real account', async () => {
    const res0 = await post('/auth/signup', { shopName: 'Boutique Sans Fin', login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' });
    const { user } = res0.json();
    const forever = await new SignJWT({ role: user.role, shopId: user.shopId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .sign(secret());
    const res = await me(forever);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('unauthorized');
  });

  test('a token signed with another secret is 401', async () => {
    const forged = await new SignJWT({ role: 'super_admin', shopId: null })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(randomUUID())
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('not-the-secret-not-the-secret-00'));
    const res = await me(forged);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('unauthorized');
  });
});

describe('renewable sessions', () => {
  const newSession = async () => {
    const res = await post('/auth/signup', { shopName: 'Boutique Relais', login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' });
    return res.json() as { token: string; refreshToken: string; expiresAt: string; user: { id: string } };
  };
  const refresh = (refreshToken: unknown) => post('/auth/refresh', { refreshToken });
  const familyRows = (userId: string) =>
    owner.query('select token_hash, family_id, revoked_at from sessions where user_id = $1', [userId]);

  test('login returns a refresh token too; only its SHA-256 is stored', async () => {
    const { user } = await newSession();
    const [{ login }] = (await owner.query('select login from users where id = $1', [user.id])).rows;
    const res = await post('/auth/login', { login, password: 'pikine-2026' });
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'login');
    const { refreshToken } = res.json();
    expect(refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const { rows } = await familyRows(user.id);
    expect(rows.map((r) => r.token_hash)).toContain(createHash('sha256').update(refreshToken).digest('hex'));
    expect(rows.map((r) => r.token_hash)).not.toContain(refreshToken);
  });

  test('refresh returns a new pair, and the old refresh token no longer works', async () => {
    const first = await newSession();
    const res = await refresh(first.refreshToken);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'refreshSession');
    const second = res.json();
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.user.id).toBe(first.user.id);
    expect((await me(second.token)).statusCode).toBe(200);
    expect((await refresh(second.refreshToken)).statusCode).toBe(200);
  });

  test('replaying a used refresh token revokes the whole family, the newer token included', async () => {
    const first = await newSession();
    const second = (await refresh(first.refreshToken)).json();
    const replay = await refresh(first.refreshToken);
    expect(replay.statusCode).toBe(401);
    expect(replay.json().error.code).toBe('bad_refresh');
    await expectContract(replay, 'refreshSession');
    expect((await refresh(second.refreshToken)).json().error.code).toBe('bad_refresh');
    expect((await familyRows(first.user.id)).rows.every((r) => r.revoked_at !== null)).toBe(true);
  });

  test('two refreshes racing with the same token: exactly one wins, and the family is revoked', async () => {
    const first = await newSession();
    const results = await Promise.all([refresh(first.refreshToken), refresh(first.refreshToken)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 401]);
    const winner = results.find((r) => r.statusCode === 200)!.json();
    expect((await refresh(winner.refreshToken)).statusCode).toBe(401);
  });

  test('a refresh that fails halfway keeps the session: the same refresh token works again', async () => {
    const first = await newSession();
    const lookup = vi.spyOn(AuthService.prototype as unknown as { findUser: () => Promise<unknown> }, 'findUser');
    lookup.mockRejectedValueOnce(new Error('database went away'));
    try {
      expect((await refresh(first.refreshToken)).statusCode).toBe(500);
    } finally {
      lookup.mockRestore();
    }
    expect((await familyRows(first.user.id)).rows.every((r) => r.revoked_at === null)).toBe(true);
    expect((await refresh(first.refreshToken)).statusCode).toBe(200);
  });

  test('a session ends 30 days after sign-in, whatever its rotations', async () => {
    const first = await newSession();
    const second = (await refresh(first.refreshToken)).json();
    const { rows } = await owner.query('select expires_at, family_expires_at from sessions where user_id = $1 order by created_at', [first.user.id]);
    const cap = rows[0].family_expires_at.getTime();
    expect(cap).toBeGreaterThan(Date.now() + 30 * 24 * 3600 * 1000 - 60_000);
    expect(cap).toBeLessThanOrEqual(Date.now() + 30 * 24 * 3600 * 1000);
    expect(rows.map((r) => r.family_expires_at.getTime())).toEqual([cap, cap]);
    expect(rows[1].expires_at.getTime()).toBe(cap);

    await owner.query("update sessions set family_expires_at = now() - interval '1 second' where user_id = $1", [first.user.id]);
    const res = await refresh(second.refreshToken);
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('bad_refresh');
  });

  test('a logout racing a refresh of the same token also revokes the token that refresh hands out', async () => {
    const first = await newSession();
    const waiting = async (n: number) => {
      for (let i = 0; i < 200; i++) {
        const { rows } = await owner.query("select count(*)::int as n from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'", [TEST_DB]);
        if (rows[0].n >= n) return;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`fewer than ${n} queries waiting on a lock`);
    };
    // Holds the token's row so the refresh queues first, then the logout behind it.
    const holder = await owner.connect();
    let rotated, loggedOut;
    try {
      await holder.query('begin');
      await holder.query('select 1 from sessions where token_hash = $1 for update', [createHash('sha256').update(first.refreshToken).digest('hex')]);
      rotated = refresh(first.refreshToken);
      await waiting(1);
      loggedOut = post('/auth/logout', { refreshToken: first.refreshToken });
      await waiting(2);
    } finally {
      await holder.query('commit');
      holder.release();
    }
    const [res, out] = await Promise.all([rotated, loggedOut]);
    expect(res!.statusCode).toBe(200);
    expect(out!.statusCode).toBe(204);
    expect((await refresh(res!.json().refreshToken)).statusCode).toBe(401);
    expect((await familyRows(first.user.id)).rows.every((r) => r.revoked_at !== null)).toBe(true);
  });

  test('an unknown, malformed or expired refresh token is 401 bad_refresh', async () => {
    const { refreshToken, user } = await newSession();
    await owner.query("update sessions set expires_at = now() - interval '1 second' where user_id = $1", [user.id]);
    for (const value of [refreshToken, 'not-a-token', 42, undefined]) {
      const res = await refresh(value);
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('bad_refresh');
    }
  });

  test('logout revokes the family; an unknown token still answers 204', async () => {
    const first = await newSession();
    const second = (await refresh(first.refreshToken)).json();
    const res = await post('/auth/logout', { refreshToken: second.refreshToken });
    expect(res.statusCode).toBe(204);
    await expectContract(res, 'logout');
    expect((await refresh(second.refreshToken)).statusCode).toBe(401);
    expect((await post('/auth/logout', { refreshToken: 'unknown' })).statusCode).toBe(204);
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

  // 101 sign-in attempts, each hashing a password: more than the default 5 s on a busy machine.
  test('on Vercel, one address guessing many accounts is stopped', { timeout: 20_000 }, async () => {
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
