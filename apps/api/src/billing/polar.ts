import { createPolar } from '@polar-sh/sdk/2026-10';

export interface Charge {
  /** Minor units, as Polar charges it. */
  amount: number;
  currency: string;
}

export interface CheckoutRequest {
  productId: string;
  shopId: string;
  moduleKey: string;
  successUrl: string;
  /** Where Polar's back button leads: the buyer left without paying. */
  returnUrl: string;
}

/** What the API needs from Polar. POLAR_MODE picks the sandbox or the fake (tests, E2E). */
export interface PolarGateway {
  /** Returns the URL of Polar's hosted checkout. */
  createCheckout(request: CheckoutRequest): Promise<string>;
  /** Returns the URL of the shop's Polar customer portal, or null if Polar has no customer for the shop. */
  createPortal(shopId: string, returnUrl: string): Promise<string | null>;
  /** The monthly amount of the product's fixed price, or null. */
  monthlyCharge(productId: string): Promise<Charge | null>;
}

export const POLAR = Symbol('POLAR');

const PRICE_TTL_MS = 10 * 60_000;

export class SandboxPolar implements PolarGateway {
  private readonly polar = createPolar({ accessToken: process.env.POLAR_ACCESS_TOKEN ?? '', environment: 'sandbox' });
  private readonly prices = new Map<string, { charge: Charge | null; until: number }>();

  async createCheckout({ productId, shopId, moduleKey, successUrl, returnUrl }: CheckoutRequest): Promise<string> {
    // The shop is Polar's external customer; the metadata is copied to the subscription,
    // so the webhook knows which shop and module it is about.
    const checkout = await this.polar.checkouts.create({
      products: [productId],
      external_customer_id: shopId,
      metadata: { shopId, moduleKey },
      success_url: successUrl,
      return_url: returnUrl,
    });
    return checkout.url;
  }

  async createPortal(shopId: string, returnUrl: string): Promise<string | null> {
    try {
      const session = await this.polar.customerSessions.create({ external_customer_id: shopId, return_url: returnUrl });
      return session.customer_portal_url;
    } catch (err) {
      // A shop that never bought is not a Polar customer: Polar refuses the session with a 422 on
      // external_customer_id. Any other failure is a real error.
      if (unknownCustomer(err)) return null;
      throw err;
    }
  }

  async monthlyCharge(productId: string): Promise<Charge | null> {
    const cached = this.prices.get(productId);
    if (cached && cached.until > Date.now()) return cached.charge;
    const product = await this.polar.products.get(productId);
    const fixed = product.prices.find((p) => 'amount_type' in p && p.amount_type === 'fixed' && !p.is_archived);
    const charge = fixed && 'price_amount' in fixed ? { amount: fixed.price_amount, currency: fixed.price_currency } : null;
    this.prices.set(productId, { charge, until: Date.now() + PRICE_TTL_MS });
    return charge;
  }
}

function unknownCustomer(err: unknown): boolean {
  const { statusCode, error } = (err ?? {}) as { statusCode?: number; error?: { detail?: { loc?: unknown[] }[] } };
  return statusCode === 422 && (error?.detail ?? []).some((d) => d.loc?.includes('external_customer_id'));
}

/** POLAR_MODE must be set: an API that silently skipped payments would be worse than one that fails. */
class UnconfiguredPolar implements PolarGateway {
  private fail(): never {
    throw new Error('POLAR_MODE must be "sandbox" or "fake"');
  }
  createCheckout = async () => this.fail();
  createPortal = async () => this.fail();
  monthlyCharge = async () => null;
}

export async function polarFromEnv(): Promise<PolarGateway> {
  if (process.env.POLAR_MODE === 'sandbox') {
    // Checked at start: unset, the first webhook or checkout would fail instead
    for (const name of ['POLAR_ACCESS_TOKEN', 'POLAR_WEBHOOK_SECRET']) {
      if (!process.env[name]) throw new Error(`${name} must be set when POLAR_MODE is sandbox`);
    }
    return new SandboxPolar();
  }
  if (process.env.POLAR_MODE === 'fake') return new (await import('./fake-polar.js')).FakePolar();
  return new UnconfiguredPolar();
}
