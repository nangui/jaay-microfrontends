import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { NestNodeApplication } from '@nestjs/platform-node';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { SignJWT } from 'jose';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.factory.js';
import { signToken } from '../src/auth/token.js';
import { POLAR, type PolarGateway } from '../src/billing/polar.js';
import { createDb, createPool } from '../src/db/client.js';
import { RealtimeService } from '../src/realtime/realtime.service.js';
import { Relay } from '../src/realtime/relay.js';
import { expectContract } from './contract.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';
import { CREDIT_PRODUCT, deliver, subscription } from './support/polar.js';

// Two API instances on the same database, as two Vercel instances would be.
const pool = createPool(appConfig());
const db = createDb(pool);
const owner = new pg.Pool(ownerConfig(TEST_DB));
const options = { relay: appConfig(), authTimeoutMs: 300 };
let one: NestNodeApplication;
let two: NestNodeApplication;
let admin: string;

beforeAll(async () => {
  [one, two] = await Promise.all([createApp(db, options), createApp(db, options)]);
  await Promise.all([one.listen(0, '127.0.0.1'), two.listen(0, '127.0.0.1')]);
  admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
});
afterAll(async () => {
  await Promise.all([one.close(), two.close()]);
  await Promise.all([pool.end(), owner.end()]);
});

interface Client {
  ws: WebSocket;
  messages: { type: string; shopId: string; modules: { key: string; active: boolean }[] }[];
  closed: Promise<number>;
  next(withinMs?: number): Promise<Client['messages'][number]>;
}

function connect(app: NestNodeApplication): Promise<Client> {
  const { port } = app.getHttpServer().address() as AddressInfo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const messages: Client['messages'] = [];
  const waiting: ((m: Client['messages'][number]) => void)[] = [];
  ws.on('message', (data) => {
    const msg = JSON.parse(String(data));
    messages.push(msg);
    waiting.shift()?.(msg);
  });
  const closed = new Promise<number>((resolve) => ws.on('close', (code) => resolve(code)));
  const next = (withinMs = 2000) =>
    new Promise<Client['messages'][number]>((resolve, reject) => {
      waiting.push(resolve);
      setTimeout(() => reject(new Error(`no message within ${withinMs} ms`)), withinMs);
    });
  return new Promise((resolve, reject) => {
    ws.on('open', () => resolve({ ws, messages, closed, next }));
    ws.on('error', reject);
  });
}

async function newShop(app: NestNodeApplication, name: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/signup',
    payload: { shopName: name, login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' },
  });
  const { token, user } = res.json();
  return { token: token as string, shopId: user.shopId as string };
}

async function signedIn(app: NestNodeApplication, token: string, extra: object = {}) {
  const client = await connect(app);
  const first = client.next();
  client.ws.send(JSON.stringify({ type: 'auth', token, ...extra }));
  await first;
  return client;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const credit = (msg: Client['messages'][number]) => msg.modules.find((m) => m.key === 'credit');

describe('realtime', () => {
  test('on sign-in, the client gets the current state of its modules', async () => {
    const shop = await newShop(one, 'Boutique Live');
    const client = await connect(one);
    const first = client.next();
    client.ws.send(JSON.stringify({ type: 'auth', token: shop.token }));
    const msg = await first;
    expect(msg).toMatchObject({ v: 1, type: 'modules.changed', shopId: shop.shopId });
    expect(msg.modules.map((m) => m.key)).toEqual(['till', 'catalog', 'credit']);
    client.ws.close();
  });

  test('an activation for shop A published by instance 2 reaches A on instance 1, and never B', async () => {
    const [a, b] = await Promise.all([newShop(one, 'Boutique A'), newShop(two, 'Boutique B')]);
    const clientA = await signedIn(one, a.token);
    // B claims shop A in its auth message: the shop comes from the token only.
    const clientB = await signedIn(two, b.token, { shopId: a.shopId });

    const pushed = clientA.next();
    const res = await two.inject({
      method: 'PATCH',
      url: `/admin/shops/${a.shopId}/modules/credit`,
      payload: { active: true },
      headers: { authorization: `Bearer ${admin}` },
    });
    expect(res.statusCode).toBe(200);
    const msg = await pushed;
    expect(msg.shopId).toBe(a.shopId);
    expect(credit(msg)).toMatchObject({ active: true });

    await sleep(1000);
    expect(clientB.messages).toHaveLength(1);
    expect(clientB.messages[0].shopId).toBe(b.shopId);
    clientA.ws.close();
    clientB.ws.close();
  });

  test('a Polar that never answers does not hold back a module change: it goes out within 2 s, without the charge', async () => {
    const shop = await newShop(one, 'Boutique Lente');
    const client = await signedIn(one, shop.token);
    // A product no instance has read yet, so its price is not cached.
    const [{ polar_product_id: product }] = (await owner.query("select polar_product_id from modules where key = 'credit'")).rows;
    await owner.query("update modules set polar_product_id = $1 where key = 'credit'", [`prod_slow_${randomUUID()}`]);
    const stuck = vi.spyOn(two.get<PolarGateway>(POLAR), 'monthlyCharge').mockImplementation(() => new Promise(() => {}));
    try {
      const pushed = client.next(2000);
      const started = Date.now();
      const res = await two.inject({
        method: 'PATCH',
        url: `/admin/shops/${shop.shopId}/modules/credit`,
        payload: { active: true },
        headers: { authorization: `Bearer ${admin}` },
      });
      expect(res.statusCode).toBe(200);
      const msg = await pushed;
      expect(Date.now() - started).toBeLessThan(2000);
      expect(credit(msg)).toMatchObject({ active: true, charged: null });
      expect(stuck).toHaveBeenCalled();
    } finally {
      stuck.mockRestore();
      await owner.query("update modules set polar_product_id = $1 where key = 'credit'", [product]);
      client.ws.close();
    }
  });

  describe('the same Polar delivery twice at once', () => {
    beforeAll(async () => void (await owner.query("update modules set polar_product_id = $1 where key = 'credit'", [CREDIT_PRODUCT])));
    const rows = async (id: string) => (await owner.query('select 1 from webhook_events where webhook_id = $1', [id])).rowCount;

    test('identical, on two instances: one change, one realtime message, recorded once', async () => {
      const shop = await newShop(one, 'Boutique Doublon');
      const client = await signedIn(one, shop.token);
      const id = randomUUID();
      const event = subscription('subscription.active', shop.shopId, new Date().toISOString());
      const res = await Promise.all([deliver(one, event, { id }), deliver(two, event, { id })]);
      expect(res.map((r) => r.statusCode)).toEqual([202, 202]);
      await sleep(1000);
      expect(client.messages.slice(1).map(credit)).toMatchObject([{ active: true }]);
      expect(await rows(id)).toBe(1);
      client.ws.close();
    });

    test('one webhook-id, whatever its content, applies once', async () => {
      const [a, b] = await Promise.all([newShop(one, 'Boutique Course A'), newShop(one, 'Boutique Course B')]);
      const clients = await Promise.all([signedIn(one, a.token), signedIn(two, b.token)]);
      const id = randomUUID();
      const at = new Date().toISOString();
      await Promise.all([
        deliver(one, subscription('subscription.active', a.shopId, at), { id }),
        deliver(two, subscription('subscription.active', b.shopId, at), { id }),
      ]);
      await sleep(1000);
      expect(clients.flatMap((c) => c.messages.slice(1))).toHaveLength(1);
      expect(await rows(id)).toBe(1);
      for (const c of clients) c.ws.close();
    });
  });

  test('after its LISTEN connection drops, an instance resends the current state, changes made meanwhile included', async () => {
    const shop = await newShop(one, 'Boutique Coupure');
    const client = await signedIn(one, shop.token);
    const dropped = await owner.query(
      "select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'jaay-relay' and datname = $1",
      [TEST_DB]
    );
    expect(dropped.rowCount).toBeGreaterThan(0);
    // No instance listens now, and a direct write sends no NOTIFY: only a resync can tell the client.
    await owner.query(
      "insert into shop_modules (shop_id, module_key, position, active, source) values ($1, 'credit', 3, true, 'admin')",
      [shop.shopId]
    );
    const msg = await client.next(3000);
    expect(msg).toMatchObject({ v: 1, type: 'modules.changed', shopId: shop.shopId });
    expect(credit(msg)).toMatchObject({ active: true });
    client.ws.close();
  });

  test('a frame larger than an auth message needs is refused (1009) before being read', async () => {
    const client = await connect(one);
    client.ws.send('x'.repeat(64 * 1024));
    expect(await client.closed).toBe(1009);
  });

  const tokenExpiringIn = (shopId: string, seconds: number) =>
    new SignJWT({ role: 'manager', shopId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(randomUUID())
      .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));

  test('the connection closes with 4440 when its token expires, so the client renews it', async () => {
    const shop = await newShop(one, 'Boutique Expire');
    const client = await signedIn(one, await tokenExpiringIn(shop.shopId, 2));
    const code = await Promise.race([client.closed, sleep(4000).then(() => -1)]);
    expect(code).toBe(4440);
  });

  test('a token already expired when signing in is closed with 4440', async () => {
    const shop = await newShop(one, 'Boutique Perime');
    const client = await connect(one);
    client.ws.send(JSON.stringify({ type: 'auth', token: await tokenExpiringIn(shop.shopId, -60) }));
    expect(await client.closed).toBe(4440);
  });

  test('a client that does not sign in in time is closed with 4401', async () => {
    const client = await connect(one);
    expect(await client.closed).toBe(4401);
  });

  test('a bad token is closed with 4401', async () => {
    const client = await connect(one);
    client.ws.send(JSON.stringify({ type: 'auth', token: 'not-a-token' }));
    expect(await client.closed).toBe(4401);
  });

  test('a token without an expiry is closed with 4401', async () => {
    const shop = await newShop(one, 'Boutique Sans Fin');
    const forever = await new SignJWT({ role: 'manager', shopId: shop.shopId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(randomUUID())
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    const client = await connect(one);
    client.ws.send(JSON.stringify({ type: 'auth', token: forever }));
    expect(await Promise.race([client.closed, sleep(2000).then(() => -1)])).toBe(4401);
  });

  test('the database connection used for LISTEN closes when the last client leaves', async () => {
    const shop = await newShop(one, 'Boutique Veille');
    const realtime = one.get(RealtimeService);
    const client = await signedIn(one, shop.token);
    expect(realtime.listening).toBe(true);
    client.ws.close();
    await client.closed;
    await sleep(100);
    expect(realtime.listening).toBe(false);
  });
});

describe('shop stats', () => {
  test('the web back-office says client: web and is not counted as a phone', async () => {
    const shop = await newShop(one, 'Boutique Web');
    const phone = await signedIn(one, shop.token);
    const web = await signedIn(one, shop.token, { client: 'web' });
    expect(web.messages[0].type).toBe('modules.changed');
    const res = await one.inject({ method: 'GET', url: '/shops/me/stats', headers: { authorization: `Bearer ${shop.token}` } });
    expect(res.json().connectedPhones).toBe(1);
    for (const c of [phone, web]) c.ws.close();
  });

  test('counts connected phones, sales of the last 7 days and active modules', async () => {
    const shop = await newShop(one, 'Boutique Stats');
    const phones = await Promise.all([signedIn(one, shop.token), signedIn(two, shop.token)]);
    const res = await one.inject({ method: 'GET', url: '/shops/me/stats', headers: { authorization: `Bearer ${shop.token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ sales7d: 0, connectedPhones: 2, activeModules: 2 });
    await expectContract(res, 'getShopStats');
    for (const p of phones) p.ws.close();
  });
});

test('a client arriving while the last one leaves keeps the relay listening', async () => {
  const relay = new Relay(appConfig(), () => {});
  try {
    const first = relay.start();
    const stopping = relay.stop();
    await Promise.allSettled([first, relay.start(), stopping]);
    expect(relay.listening).toBe(true);
  } finally {
    await relay.stop();
  }
});
