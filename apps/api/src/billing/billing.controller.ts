import { Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { Auth, Roles, Writes, type AuthContext } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { modules } from '../db/schema.js';
import { ApiError } from '../http/api-error.js';
import { ModulesService } from '../modules/modules.service.js';
import { POLAR, type PolarGateway } from './polar.js';

function webUrl(): string {
  const url = process.env.WEB_URL;
  if (!url) throw new Error('WEB_URL must be set');
  return url.replace(/\/$/, '');
}

/** Buying happens on the web only (spec § 4); the apps show active modules. */
@Controller('shops/me')
@Roles('manager')
export class BillingController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(POLAR) private readonly polar: PolarGateway,
    private readonly modules: ModulesService
  ) {}

  @Post('modules/:key/checkout')
  @HttpCode(200)
  @Writes()
  async checkout(@Auth() auth: AuthContext, @Param('key') key: string) {
    const shopId = auth.shopId!;
    const [product] = await this.db.select({ id: modules.polarProductId }).from(modules).where(eq(modules.key, key));
    if (!product?.id) throw new ApiError(404, 'not_found', `The ${key} module is not for sale`);
    if ((await this.modules.list(shopId)).some((m) => m.key === key && m.active)) {
      throw new ApiError(409, 'already_active', `The ${key} module is already active`);
    }
    const back = (state: 'pending' | 'failed') => `${webUrl()}/espace?checkout=${state}&module=${encodeURIComponent(key)}`;
    const url = await this.polar.createCheckout({ productId: product.id, shopId, moduleKey: key, successUrl: back('pending'), returnUrl: back('failed') });
    return { url };
  }

  @Post('billing/portal')
  @HttpCode(200)
  async portal(@Auth() auth: AuthContext) {
    const url = await this.polar.createPortal(auth.shopId!, `${webUrl()}/espace`);
    if (!url) throw new ApiError(404, 'no_billing', 'This shop has no purchases on Polar yet');
    return { url };
  }
}
