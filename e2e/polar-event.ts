import { createHmac, randomUUID } from 'node:crypto';

/** Sends a Polar subscription.active for the shop, signed like Standard Webhooks with this run's key. */
export async function subscriptionActive(shopId: string, moduleKey = 'credit'): Promise<number> {
  const body = JSON.stringify({
    type: 'subscription.active',
    timestamp: new Date().toISOString(),
    data: { id: `sub_${shopId}`, status: 'active', metadata: { shopId, moduleKey } },
  });
  const id = randomUUID();
  const ts = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', process.env.E2E_WEBHOOK_SECRET!).update(`${id}.${ts}.${body}`).digest('base64');
  const res = await fetch('http://localhost:3000/webhooks/polar', {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': `v1,${signature}` },
  });
  return res.status;
}
