import { Controller, HttpCode, Inject, Logger, Post, Req } from '@nestjs/common';
import { webhooks } from '@polar-sh/sdk/2026-10';
import { eq } from 'drizzle-orm';
import { Public } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { webhookEvents } from '../db/schema.js';
import { isUuid } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { ModulesService } from '../modules/modules.service.js';

/** Events that change access. canceled keeps access until the period ends, then revoked arrives. */
const ACCESS: Record<string, boolean> = { 'subscription.active': true, 'subscription.revoked': false };

interface RawRequest {
  rawBody?: Buffer;
  headers: Record<string, string | string[] | undefined>;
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
    let event: { type: string; timestamp?: string; data?: { metadata?: Record<string, unknown> } };
    try {
      event = (await webhooks.validateEvent(req.rawBody ?? '', headers, process.env.POLAR_WEBHOOK_SECRET ?? '')) as typeof event;
    } catch (err) {
      if (err instanceof webhooks.PolarWebhookVerificationError) throw new ApiError(403, 'bad_signature', 'Signature does not match');
      if (err instanceof webhooks.PolarWebhookUnknownTypeError) return;
      if (err instanceof webhooks.PolarWebhookError) throw new ApiError(400, 'invalid', 'Unreadable webhook payload');
      throw err;
    }

    // Polar may deliver an event more than once: the webhook-id is applied once.
    const webhookId = headers['webhook-id'];
    const [seen] = await this.db.select().from(webhookEvents).where(eq(webhookEvents.webhookId, webhookId));
    if (seen) return;

    const active = ACCESS[event.type];
    const { shopId, moduleKey } = event.data?.metadata ?? {};
    // The SDK checks the signature, not the fields: a signed event can still lack them.
    const at = new Date(event.timestamp ?? Number.NaN);
    if (active !== undefined) {
      if (typeof shopId === 'string' && isUuid(shopId) && typeof moduleKey === 'string' && !Number.isNaN(at.getTime())) {
        // An event older than the one that set the current state is ignored by setActive.
        await this.modules.setActive(shopId, moduleKey, active, 'subscription', at).catch((err) => {
          if (err instanceof ApiError && err.getStatus() === 404) return this.logger.warn(`${event.type}: ${err.message}`);
          throw err;
        });
      } else {
        this.logger.warn(`${event.type} without a timestamp or shopId and moduleKey metadata, ignored`);
      }
    }
    await this.db.insert(webhookEvents).values({ webhookId }).onConflictDoNothing();
  }
}
