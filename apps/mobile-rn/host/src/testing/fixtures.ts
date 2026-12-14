// Test data from the contract's examples (packages/contract/fixtures), validated against openapi.yaml.
import type { components } from '../api/schema';
import sessionJson from '../../../../../packages/contract/fixtures/Session.json';
import shopModuleJson from '../../../../../packages/contract/fixtures/ShopModule.json';
import tillDayJson from '../../../../../packages/contract/fixtures/TillDay.json';

export type Session = components['schemas']['Session'];
export type ShopModule = components['schemas']['ShopModule'];
export type TillDay = components['schemas']['TillDay'];

export const session = sessionJson as Session;
export const tillDay = tillDayJson as TillDay;

/** The contract's example is Crédit client, a paid module: 5 000 FCFA a month, 7,62 € charged. */
const credit = shopModuleJson as ShopModule;

/** A shop's three modules, in the API's app order; each one carries a price the app must never show. */
export function shopModules(active: Partial<Record<ShopModule['key'], boolean>> = {}): ShopModule[] {
  return [
    { key: 'till', name: 'Caisse', included: true, active: active.till ?? true, position: 1, priceFcfa: null, charged: null, source: 'included' },
    { key: 'catalog', name: 'Catalogue & stock', included: false, active: active.catalog ?? true, position: 2, priceFcfa: 3000, charged: { amount: 457, currency: 'eur' }, source: 'subscription' },
    { ...credit, active: active.credit ?? credit.active },
  ];
}

/** An openapi-fetch compatible fetch that answers one JSON body and records the requests. */
export function fakeFetch(status: number, body?: unknown) {
  return jest.fn(async (_request: Request) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

export type RealtimeMessage = components['schemas']['RealtimeMessage'];

/** The shop's module state as the API pushes it over /ws. */
export function moduleState(modules: ShopModule[], emittedAt = '2026-12-14T10:00:00.000Z'): RealtimeMessage {
  return { v: 1, type: 'modules.changed', shopId: session.user.shopId!, modules, emittedAt };
}

/** A realtime client faked by hand: `push` delivers a module state to the subscribers. */
export function fakeRealtime() {
  const listeners = new Set<(message: RealtimeMessage) => void>();
  return {
    start: jest.fn(),
    stop: jest.fn(),
    resume: jest.fn(),
    subscribe: jest.fn((listener: (message: RealtimeMessage) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    }),
    push: (message: RealtimeMessage) => listeners.forEach((listener) => listener(message)),
  };
}
