import { describe, expect, test, vi } from 'vitest';
import { ChargeCache } from '../src/billing/charges.js';
import type { Charge, PolarGateway } from '../src/billing/polar.js';

const price: Charge = { amount: 762, currency: 'eur' };

function polarAnswering(monthlyCharge: PolarGateway['monthlyCharge']) {
  const polar = { createCheckout: vi.fn(), createPortal: vi.fn(), monthlyCharge: vi.fn(monthlyCharge) };
  return polar;
}
const cache = (polar: PolarGateway, ttlMs = 60_000, timeoutMs = 50) => new ChargeCache(polar, { charges: { ttlMs, timeoutMs } });

describe('Polar prices', () => {
  test('a price read once is served from the cache until it expires', async () => {
    const polar = polarAnswering(async () => price);
    const charges = cache(polar);
    expect(await charges.get('prod_a')).toEqual(price);
    expect(await charges.get('prod_a')).toEqual(price);
    expect(polar.monthlyCharge).toHaveBeenCalledTimes(1);
  });

  test('a Polar that never answers gives null within the timeout, and its request is aborted', async () => {
    let signal: AbortSignal | undefined;
    const polar = polarAnswering((_id, s) => ((signal = s), new Promise(() => {})));
    const started = Date.now();
    expect(await cache(polar).get('prod_a')).toBeNull();
    expect(Date.now() - started).toBeLessThan(500);
    expect(signal?.aborted).toBe(true);
  });

  test('after a failure, the last known price is served, even expired', async () => {
    const polar = polarAnswering(async () => price);
    const charges = cache(polar, 0);
    expect(await charges.get('prod_a')).toEqual(price);
    polar.monthlyCharge.mockRejectedValue(new Error('Polar down'));
    expect(await charges.get('prod_a')).toEqual(price);
    polar.monthlyCharge.mockImplementation(() => new Promise(() => {}));
    expect(await charges.get('prod_a')).toEqual(price);
    expect(polar.monthlyCharge).toHaveBeenCalledTimes(3);
  });

  test('a price never read and a failing Polar give null', async () => {
    const polar = polarAnswering(async () => Promise.reject(new Error('Polar down')));
    expect(await cache(polar).get('prod_a')).toBeNull();
  });

  test('concurrent reads of one product share one Polar call', async () => {
    let answer!: (c: Charge) => void;
    const polar = polarAnswering(() => new Promise((resolve) => (answer = resolve)));
    const charges = cache(polar, 60_000, 1000);
    const reads = Promise.all([charges.get('prod_a'), charges.get('prod_a'), charges.get('prod_a')]);
    answer(price);
    expect(await reads).toEqual([price, price, price]);
    expect(polar.monthlyCharge).toHaveBeenCalledTimes(1);
  });
});
