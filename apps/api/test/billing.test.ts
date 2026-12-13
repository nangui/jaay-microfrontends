import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { NotFoundException, type Logger } from '@nestjs/common';
import { NodeAdapter, type NestNodeApplication } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { signToken } from '../src/auth/token.js';
import { POLAR, SandboxPolar, type PolarGateway } from '../src/billing/polar.js';
import { WebhookController } from '../src/billing/webhook.controller.js';
import { createDb, createPool } from '../src/db/client.js';
import { ApiError } from '../src/http/api-error.js';
import { ModulesService } from '../src/modules/modules.service.js';
import { MODULE_EVENTS, type ModuleEvents } from '../src/modules/module-events.js';
import { expectContract } from './contract.js';
import { appConfig, ownerConfig, TEST_DB } from './support/pg.js';
import { CREDIT_PRODUCT, deliver as deliverTo, subscription } from './support/polar.js';

const pool = createPool(appConfig());
const owner = new pg.Pool(ownerConfig(TEST_DB));
const published: Parameters<ModuleEvents['publish']>[0][] = [];
let app: NestNodeApplication;

beforeAll(async () => {
  await owner.query("update modules set polar_product_id = $1 where key = 'credit'", [CREDIT_PRODUCT]);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(createDb(pool))] })
    .overrideProvider(MODULE_EVENTS)
    .useValue({ publish: async (msg) => void published.push(msg) } satisfies ModuleEvents)
    .compile();
  app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter(), { rawBody: true });
  await app.init();
});
afterAll(async () => {
  await app.close();
  await Promise.all([pool.end(), owner.end()]);
});
beforeEach(() => void (published.length = 0));

async function newShop() {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/signup',
    payload: { shopName: 'Boutique Polar', login: `${randomUUID()}@jaay.example`, password: 'pikine-2026' },
  });
  const { token, user } = res.json();
  return { token: token as string, shopId: user.shopId as string };
}
const authed = (method: 'GET' | 'POST', url: string, token: string) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${token}` } });

const deliver = (event: object | string, options?: { id?: string; secret?: string }) => deliverTo(app, event, options);
const recorded = async (webhookId: string) =>
  (await owner.query('select 1 from webhook_events where webhook_id = $1', [webhookId])).rowCount === 1;
async function creditOf(token: string) {
  const res = await authed('GET', '/shops/me/modules', token);
  return res.json().modules.find((m: { key: string }) => m.key === 'credit');
}

describe('webhooks', () => {
  test('a wrong signature is 403 and changes nothing', async () => {
    const shop = await newShop();
    const res = await deliver(subscription('subscription.active', shop.shopId, new Date().toISOString()), { secret: 'not-the-secret' });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('bad_signature');
    await expectContract(res, 'receivePolarWebhook');
    expect((await creditOf(shop.token)).active).toBe(false);
    expect(published).toHaveLength(0);
  });

  test('subscription.active turns the module on, with one realtime message', async () => {
    const shop = await newShop();
    const res = await deliver(subscription('subscription.active', shop.shopId, new Date().toISOString()));
    expect(res.statusCode).toBe(202);
    await expectContract(res, 'receivePolarWebhook');
    expect(await creditOf(shop.token)).toMatchObject({ active: true, source: 'subscription' });
    expect(published).toHaveLength(1);
  });

  test('a delivery repeated with the same webhook-id is applied once', async () => {
    const shop = await newShop();
    const id = randomUUID();
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'), { id });
    // Same id, different content: a duplicate is recognised by its id alone.
    expect((await deliver(subscription('subscription.revoked', shop.shopId, '2026-12-11T11:00:00Z'), { id })).statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(true);
    expect(published).toHaveLength(1);
  });

  test('a revoked event older than the active one is ignored', async () => {
    const shop = await newShop();
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'));
    await deliver(subscription('subscription.revoked', shop.shopId, '2026-12-11T09:00:00Z'));
    expect((await creditOf(shop.token)).active).toBe(true);
  });

  test('subscription.revoked turns the module off; canceled keeps it until the period ends', async () => {
    const shop = await newShop();
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'));
    expect((await deliver(subscription('subscription.canceled', shop.shopId, '2026-12-11T10:30:00Z'))).statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(true);
    await deliver(subscription('subscription.revoked', shop.shopId, '2026-12-11T11:00:00Z'));
    expect((await creditOf(shop.token)).active).toBe(false);
    expect(published).toHaveLength(2);
  });

  test('an active event older than a revoked one is ignored, even when the module was already off', async () => {
    const shop = await newShop();
    await deliver(subscription('subscription.revoked', shop.shopId, '2026-12-11T11:00:00Z'));
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'));
    expect((await creditOf(shop.token)).active).toBe(false);
    expect(published).toHaveLength(0);
  });

  test('a webhook older than the super-admin\'s switch does not undo it', async () => {
    const shop = await newShop();
    const admin = await signToken({ sub: randomUUID(), role: 'super_admin', shopId: null });
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'));
    const off = await app.inject({ method: 'PATCH', url: `/admin/shops/${shop.shopId}/modules/credit`, payload: { active: false }, headers: { authorization: `Bearer ${admin}` } });
    expect(off.statusCode).toBe(200);
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:05:00Z'));
    expect((await creditOf(shop.token)).active).toBe(false);
  });

  test('a subscription event never switches an included module', async () => {
    const shop = await newShop();
    const event = subscription('subscription.revoked', shop.shopId, new Date().toISOString());
    event.data.metadata.moduleKey = 'till';
    expect((await deliver(event)).statusCode).toBe(202);
    const modules = (await authed('GET', '/shops/me/modules', shop.token)).json().modules;
    expect(modules.find((m: { key: string }) => m.key === 'till').active).toBe(true);
  });

  test('a signed event without a timestamp or data is accepted and ignored, not a server error', async () => {
    const shop = await newShop();
    const noTime = { type: 'subscription.active', data: { metadata: { shopId: shop.shopId, moduleKey: 'credit' } } };
    expect((await deliver(noTime)).statusCode).toBe(202);
    expect((await deliver({ type: 'subscription.active', timestamp: new Date().toISOString() })).statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(false);
  });

  test('an unknown event type is accepted and ignored; an unreadable body is 400', async () => {
    const res = await deliver({ type: 'something.new', timestamp: new Date().toISOString(), data: {} });
    expect(res.statusCode).toBe(202);
    const bad = await deliver('{not json');
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe('invalid');
    await expectContract(bad, 'receivePolarWebhook');
  });

  // The metadata is only what the checkout was given: product and customer must agree with it.
  type Event = ReturnType<typeof subscription>;
  test.each<[string, (e: Event, otherShop: string) => void]>([
    ['the product of another module', (e) => void (e.data.product_id = 'prod_test_other')],
    ['no product', (e) => void (e.data.product_id = undefined)],
    ['the customer of another shop', (e, otherShop) => void (e.data.customer.external_id = otherShop)],
    ['a customer without external id', (e) => void (e.data.customer.external_id = null)],
  ])('an event with %s is ignored and not recorded, with a warning that names no shop', async (_, spoil) => {
    const [shop, other] = await Promise.all([newShop(), newShop()]);
    const event = subscription('subscription.active', shop.shopId, new Date().toISOString());
    spoil(event, other.shopId);
    const { logger } = app.get(WebhookController) as unknown as { logger: Logger };
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const id = randomUUID();
    const res = await deliver(event, { id });
    const logged = warn.mock.calls.map((c) => String(c[0])).join('\n');
    warn.mockRestore();
    expect(res.statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(false);
    expect((await creditOf(other.token)).active).toBe(false);
    expect(published).toHaveLength(0);
    expect(await recorded(id)).toBe(false);
    expect(logged).toContain('subscription.active');
    expect(logged).toContain(id);
    expect(logged).not.toContain(shop.shopId);
    expect(logged).not.toContain(other.shopId);
  });

  test('a revoked event acts on its metadata and customer, whatever its product: a plan change keeps the metadata', async () => {
    const shop = await newShop();
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'));
    const event = subscription('subscription.revoked', shop.shopId, '2026-12-11T11:00:00Z');
    event.data.product_id = 'prod_test_other';
    expect((await deliver(event)).statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(false);
  });

  test('a revoked event for another shop as the customer is ignored and not recorded', async () => {
    const [shop, other] = await Promise.all([newShop(), newShop()]);
    await deliver(subscription('subscription.active', shop.shopId, '2026-12-11T10:00:00Z'));
    const event = subscription('subscription.revoked', shop.shopId, '2026-12-11T11:00:00Z');
    event.data.customer.external_id = other.shopId;
    const id = randomUUID();
    expect((await deliver(event, { id })).statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(true);
    expect(await recorded(id)).toBe(false);
  });

  test('an event type that changes no access is not recorded', async () => {
    const shop = await newShop();
    const id = randomUUID();
    expect((await deliver(subscription('subscription.canceled', shop.shopId, new Date().toISOString()), { id })).statusCode).toBe(202);
    expect(await recorded(id)).toBe(false);
  });

  test('an event refused for its product applies when redelivered after the product is set right', async () => {
    const shop = await newShop();
    const id = randomUUID();
    const event = subscription('subscription.active', shop.shopId, new Date().toISOString());
    await owner.query("update modules set polar_product_id = 'prod_test_wrong' where key = 'credit'");
    try {
      expect((await deliver(event, { id })).statusCode).toBe(202);
      expect((await creditOf(shop.token)).active).toBe(false);
    } finally {
      await owner.query("update modules set polar_product_id = $1 where key = 'credit'", [CREDIT_PRODUCT]);
    }
    expect((await deliver(event, { id })).statusCode).toBe(202);
    expect((await creditOf(shop.token)).active).toBe(true);
    expect(await recorded(id)).toBe(true);
  });

  test('an event for a shop that no longer exists is recorded once and dropped', async () => {
    const gone = randomUUID();
    const id = randomUUID();
    const event = subscription('subscription.active', gone, new Date().toISOString());
    expect((await deliver(event, { id })).statusCode).toBe(202);
    expect((await deliver(event, { id })).statusCode).toBe(202);
    expect((await owner.query('select 1 from webhook_events where webhook_id = $1', [id])).rowCount).toBe(1);
  });

  test('any other not-found while applying is a 500 that records nothing, so Polar retries', async () => {
    const shop = await newShop();
    const failing = vi
      .spyOn(app.get(ModulesService), 'setActive')
      .mockRejectedValueOnce(new ApiError(404, 'not_found', 'No module credit'))
      .mockRejectedValueOnce(new NotFoundException());
    try {
      for (let i = 0; i < 2; i++) {
        const id = randomUUID();
        expect((await deliver(subscription('subscription.active', shop.shopId, new Date().toISOString()), { id })).statusCode).toBe(500);
        expect(await recorded(id)).toBe(false);
      }
    } finally {
      failing.mockRestore();
    }
  });

  test('a change that fails records nothing, so Polar\'s retry applies it', async () => {
    const shop = await newShop();
    const events = app.get<ModuleEvents>(MODULE_EVENTS);
    const down = vi.spyOn(events, 'publish').mockRejectedValueOnce(new Error('relay down'));
    const id = randomUUID();
    const event = subscription('subscription.active', shop.shopId, new Date().toISOString());
    expect((await deliver(event, { id })).statusCode).toBe(500);
    down.mockRestore();
    expect(await recorded(id)).toBe(false);
    expect((await creditOf(shop.token)).active).toBe(false);
    expect((await deliver(event, { id })).statusCode).toBe(202);
    expect(await recorded(id)).toBe(true);
    expect((await creditOf(shop.token)).active).toBe(true);
  });
});

describe('checkout and portal', () => {
  test('the manager gets a checkout URL; the module shows its price and the amount Polar charges', async () => {
    const shop = await newShop();
    expect(await creditOf(shop.token)).toMatchObject({ priceFcfa: 5000, charged: { amount: 762, currency: 'eur' } });
    const res = await authed('POST', '/shops/me/modules/credit/checkout', shop.token);
    expect(res.statusCode).toBe(200);
    expect(res.json().url).toBe(`${process.env.WEB_URL}/espace?checkout=pending&module=credit`);
    await expectContract(res, 'createModuleCheckout');
  });

  test('leaving Polar\'s checkout with its back button returns to the shop space, marked as not paid', async () => {
    const shop = await newShop();
    const spy = vi.spyOn(app.get<PolarGateway>(POLAR), 'createCheckout');
    await authed('POST', '/shops/me/modules/credit/checkout', shop.token);
    expect(spy.mock.calls[0][0]).toMatchObject({
      shopId: shop.shopId,
      moduleKey: 'credit',
      returnUrl: `${process.env.WEB_URL}/espace?checkout=failed&module=credit`,
    });
    spy.mockRestore();
  });

  test('buying an active module is 409, an included or unknown one 404', async () => {
    const shop = await newShop();
    await deliver(subscription('subscription.active', shop.shopId, new Date().toISOString()));
    let res = await authed('POST', '/shops/me/modules/credit/checkout', shop.token);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('already_active');
    await expectContract(res, 'createModuleCheckout');
    for (const key of ['till', 'loyalty']) {
      res = await authed('POST', `/shops/me/modules/${key}/checkout`, shop.token);
      expect(res.statusCode, key).toBe(404);
      await expectContract(res, 'createModuleCheckout');
    }
  });

  test('a cashier cannot buy', async () => {
    const shop = await newShop();
    const login = `${randomUUID()}@jaay.example`;
    await app.inject({
      method: 'POST',
      url: '/shops/me/users',
      payload: { login, password: 'caisse-2026' },
      headers: { authorization: `Bearer ${shop.token}` },
    });
    const cashier = (await app.inject({ method: 'POST', url: '/auth/login', payload: { login, password: 'caisse-2026' } })).json().token;
    const res = await authed('POST', '/shops/me/modules/credit/checkout', cashier);
    expect(res.statusCode).toBe(403);
    await expectContract(res, 'createModuleCheckout');
  });

  test('the manager gets the billing portal URL', async () => {
    const shop = await newShop();
    const res = await authed('POST', '/shops/me/billing/portal', shop.token);
    expect(res.statusCode).toBe(200);
    await expectContract(res, 'createBillingPortal');
  });

  test('a shop Polar does not know as a customer gets 404 no_billing, not a 500', async () => {
    const shop = await newShop();
    const spy = vi.spyOn(app.get<PolarGateway>(POLAR), 'createPortal').mockResolvedValue(null);
    const res = await authed('POST', '/shops/me/billing/portal', shop.token);
    spy.mockRestore();
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('no_billing');
    await expectContract(res, 'createBillingPortal');
  });

  test('Polar\'s "Customer does not exist" means no portal; its other errors still fail', async () => {
    const polar = new SandboxPolar();
    const sessions = (polar as unknown as { polar: { customerSessions: { create: () => Promise<unknown> } } }).polar.customerSessions;
    const unknownCustomer = Object.assign(new Error('Polar API returned an error: 422'), {
      statusCode: 422,
      error: { error: 'PolarRequestValidationError', detail: [{ loc: ['body', 'external_customer_id'], msg: 'Customer does not exist.' }] },
    });
    sessions.create = vi.fn().mockRejectedValue(unknownCustomer);
    await expect(polar.createPortal('shop', 'https://web.test/espace')).resolves.toBeNull();
    const down = Object.assign(new Error('Polar API returned an error: 503'), { statusCode: 503 });
    sessions.create = vi.fn().mockRejectedValue(down);
    await expect(polar.createPortal('shop', 'https://web.test/espace')).rejects.toBe(down);
  });
});

describe('Polar configuration', () => {
  test('in sandbox mode, a missing webhook secret or token stops the start instead of failing on the first payment', async () => {
    const { polarFromEnv } = await import('../src/billing/polar.js');
    vi.stubEnv('POLAR_MODE', 'sandbox');
    vi.stubEnv('POLAR_ACCESS_TOKEN', 'polar_oat_test');
    try {
      vi.stubEnv('POLAR_WEBHOOK_SECRET', '');
      await expect(polarFromEnv()).rejects.toThrow(/POLAR_WEBHOOK_SECRET must be set/);
      vi.stubEnv('POLAR_WEBHOOK_SECRET', 'whsec');
      vi.stubEnv('POLAR_ACCESS_TOKEN', '');
      await expect(polarFromEnv()).rejects.toThrow(/POLAR_ACCESS_TOKEN must be set/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
