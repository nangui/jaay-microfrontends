import { createHmac, randomUUID } from 'node:crypto';
import type { NestNodeApplication } from '@nestjs/platform-node';

/** The Polar product of the credit module in the test database (each test file sets it). */
export const CREDIT_PRODUCT = 'prod_test_credit';

/** A subscription event as Polar sends it after this API's checkout: the shop is the external customer. */
export function subscription(type: string, shopId: string, timestamp: string) {
  return {
    type,
    timestamp,
    data: {
      id: `sub_${shopId}`,
      status: 'active',
      product_id: CREDIT_PRODUCT as string | undefined,
      customer: { id: `cus_${shopId}`, external_id: shopId as string | null | undefined },
      metadata: { shopId, moduleKey: 'credit' },
    },
  };
}

/** A Polar delivery, signed like Standard Webhooks with the test secret. */
export function deliver(
  app: NestNodeApplication,
  event: object | string,
  { id = randomUUID(), secret = process.env.POLAR_WEBHOOK_SECRET! } = {}
) {
  const body = typeof event === 'string' ? event : JSON.stringify(event);
  const ts = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', secret).update(`${id}.${ts}.${body}`).digest('base64');
  return app.inject({
    method: 'POST',
    url: '/webhooks/polar',
    payload: body,
    headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': `v1,${signature}` },
  });
}
