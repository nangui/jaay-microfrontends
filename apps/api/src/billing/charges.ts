import { Inject, Injectable } from '@nestjs/common';
import { API_OPTIONS, type ApiOptions } from '../api-options.js';
import { POLAR, type Charge, type PolarGateway } from './polar.js';

const TTL_MS = 10 * 60_000;
const TIMEOUT_MS = 1500;

/**
 * What Polar charges per product, kept by this instance for 10 minutes. A module change and a
 * WebSocket sign-in read it, so Polar is given 1.5 s at most: when it fails or is slow, the last
 * price known is shown (even expired), or none.
 */
@Injectable()
export class ChargeCache {
  private readonly known = new Map<string, { charge: Charge | null; until: number }>();
  private readonly reading = new Map<string, Promise<Charge | null>>();
  private readonly ttlMs: number;
  private readonly timeoutMs: number;

  constructor(@Inject(POLAR) private readonly polar: PolarGateway, @Inject(API_OPTIONS) options: ApiOptions) {
    this.ttlMs = options.charges?.ttlMs ?? TTL_MS;
    this.timeoutMs = options.charges?.timeoutMs ?? TIMEOUT_MS;
  }

  get(productId: string): Promise<Charge | null> {
    const known = this.known.get(productId);
    if (known && known.until > Date.now()) return Promise.resolve(known.charge);
    let reading = this.reading.get(productId);
    if (!reading) {
      reading = this.read(productId).finally(() => this.reading.delete(productId));
      this.reading.set(productId, reading);
    }
    return reading;
  }

  private async read(productId: string): Promise<Charge | null> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    // The signal cancels Polar's request; the race also bounds a gateway that ignores it.
    const timedOut = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    try {
      const charge = await Promise.race([this.polar.monthlyCharge(productId, signal), timedOut]);
      this.known.set(productId, { charge, until: Date.now() + this.ttlMs });
      return charge;
    } catch {
      return this.known.get(productId)?.charge ?? null;
    }
  }
}
