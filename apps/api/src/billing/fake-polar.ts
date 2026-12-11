import type { Charge, CheckoutRequest, PolarGateway } from './polar.js';

/**
 * POLAR_MODE=fake, for tests and the E2E run: no network. Checkout sends the buyer straight to
 * the success URL; the module turns on only when a signed webhook arrives, as with Polar.
 */
export class FakePolar implements PolarGateway {
  async createCheckout({ successUrl }: CheckoutRequest): Promise<string> {
    return successUrl;
  }

  async createPortal(_shopId: string, returnUrl: string): Promise<string> {
    return returnUrl;
  }

  /** 5,000 FCFA at the fixed rate of 655.957 FCFA per euro. */
  async monthlyCharge(): Promise<Charge> {
    return { amount: 762, currency: 'eur' };
  }
}
