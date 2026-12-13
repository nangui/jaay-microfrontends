import { Controller, HttpCode, HttpException, Inject, Logger, Post, Req } from '@nestjs/common';
import { webhooks } from '@polar-sh/sdk/2026-10';
import { eq } from 'drizzle-orm';
import { Public } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { modules, webhookEvents } from '../db/schema.js';
import { isUuid, type Tx } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { ModulesService, NoSuchShop } from '../modules/modules.service.js';

/** Events that change access. canceled keeps access until the period ends, then revoked arrives. */
const ACCESS: Record<string, boolean> = { 'subscription.active': true, 'subscription.revoked': false };

/**
 * What is read from an event. For subscriptions, data is the SDK's Subscription (product_id,
 * customer.external_id, metadata), but the SDK checks the signature, not the fields: any may lack.
 */
interface PolarEvent {
  type: string;
  timestamp?: string;
  data?: { product_id?: unknown; customer?: { external_id?: unknown } | null; metadata?: Record<string, unknown> };
}

interface AccessChange {
  shopId: string;
  moduleKey: string;
  active: boolean;
  at: Date;
}

interface RawRequest {
  rawBody?: Buffer;
  headers: Record<string, string | string[] | undefined>;
}

/** Records a webhook-id; false if it already was. A concurrent duplicate waits here for the first to end. */
async function record(db: Db | Tx, webhookId: string): Promise<boolean> {
  const rows = await db.insert(webhookEvents).values({ webhookId }).onConflictDoNothing().returning({ id: webhookEvents.webhookId });
  return rows.length === 1;
}

@Controller('webhooks/polar')
export class WebhookController {
  private readonly logger = new Logger('PolarWebhook');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly modules: ModulesService
  ) {}

  /** Answers 2xx quickly: Polar expects it within 10 s and retries otherwise. */
  @Public()
  @Post()
  @HttpCode(202)
  async receive(@Req() req: RawRequest): Promise<void> {
    const headers = Object.fromEntries(
      Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))
    ) as Record<string, string>;
    let event: PolarEvent;
    try {
      event = (await webhooks.validateEvent(req.rawBody ?? '', headers, process.env.POLAR_WEBHOOK_SECRET ?? '')) as PolarEvent;
    } catch (err) {
      if (err instanceof webhooks.PolarWebhookVerificationError) throw new ApiError(403, 'bad_signature', 'Signature does not match');
      if (err instanceof webhooks.PolarWebhookUnknownTypeError) return;
      if (err instanceof webhooks.PolarWebhookError) throw new ApiError(400, 'invalid', 'Unreadable webhook payload');
      throw err;
    }

    // Polar may deliver an event more than once: the webhook-id is applied once. An event refused
    // by the checks is not recorded, so a redelivery after a configuration fix applies it.
    const webhookId = headers['webhook-id'];
    const change = await this.accessChange(event, webhookId);
    if (!change) return;
    // The webhook-id is recorded in the change's transaction: a change that fails records
    // nothing, so Polar's retry applies it. An event older than the current state is ignored.
    // Only a shop that is gone is recorded and dropped; any other error is a 500 Polar retries.
    const { shopId, moduleKey, active, at } = change;
    await this.modules.setActive(shopId, moduleKey, active, 'subscription', at, (tx) => record(tx, webhookId)).catch(async (err) => {
      if (err instanceof NoSuchShop) {
        this.logger.warn(`${event.type} ${webhookId}: ${err.message}, ignored`);
        return void (await record(this.db, webhookId));
      }
      // Another 4xx here is our fault, not Polar's: a 500, reported, that Polar retries.
      throw err instanceof HttpException ? new Error(`${event.type} ${webhookId} not applied`, { cause: err }) : err;
    });
  }

  /**
   * The change an event asks for, or null. The metadata is what our checkout set, so the event
   * acts only if Polar's own fields agree: the shop as the customer, and for an activation the
   * module's product. A revocation skips the product: turning off is the safe direction, and a
   * plan change keeps the metadata. Warnings name the event and webhook-id only.
   */
  private async accessChange(event: PolarEvent, webhookId: string): Promise<AccessChange | null> {
    const active = ACCESS[event.type];
    if (active === undefined) return null;
    const ignore = (why: string) => (this.logger.warn(`${event.type} ${webhookId} ${why}, ignored`), null);
    const { shopId, moduleKey } = event.data?.metadata ?? {};
    const at = new Date(event.timestamp ?? Number.NaN);
    if (typeof shopId !== 'string' || !isUuid(shopId) || typeof moduleKey !== 'string' || Number.isNaN(at.getTime())) {
      return ignore('without a timestamp or shopId and moduleKey metadata');
    }
    const [module] = await this.db.select({ productId: modules.polarProductId }).from(modules).where(eq(modules.key, moduleKey));
    if (!module) return ignore('is for no known module');
    if (active && (!module.productId || event.data?.product_id !== module.productId)) return ignore('is not for its module\'s product');
    if (event.data?.customer?.external_id !== shopId) return ignore('is not for its shop as the customer');
    return { shopId, moduleKey, active, at };
  }
}
