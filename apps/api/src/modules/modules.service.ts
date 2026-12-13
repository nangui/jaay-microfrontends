import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DB, type Db } from '../db/client.js';
import { modules, shopModules, shops } from '../db/schema.js';
import { withShop, type Tx } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { ChargeCache } from '../billing/charges.js';
import type { Charge } from '../billing/polar.js';
import { MODULE_EVENTS, type ModuleEvents, type ShopModule } from './module-events.js';

/** Default order, for inactive modules and new shops. */
export const MODULE_ORDER = ['till', 'catalog', 'credit'];
const byDefaultOrder = (a: { key: string }, b: { key: string }) => MODULE_ORDER.indexOf(a.key) - MODULE_ORDER.indexOf(b.key);

type Source = ShopModule['source'];

/** The shop is gone: told apart from any other 404, so a webhook for it can be dropped. Answered as not_found. */
export class NoSuchShop extends ApiError {
  constructor() {
    super(404, 'not_found', 'No such shop');
  }
}
type Charges = Map<string, Charge | null>;

@Injectable()
export class ModulesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(MODULE_EVENTS) private readonly events: ModuleEvents,
    private readonly prices: ChargeCache
  ) {}

  /** The shop's modules in app order: active ones by position, then inactive ones. 404 if no such shop. */
  async list(shopId: string): Promise<ShopModule[]> {
    const charges = await this.charges();
    return withShop(this.db, shopId, async (tx) => {
      await this.lockShop(tx, shopId, false);
      return this.read(tx, shopId, charges);
    });
  }

  async isActive(shopId: string, key: string): Promise<boolean> {
    const modulesNow = await withShop(this.db, shopId, (tx) => this.read(tx, shopId, new Map()));
    return modulesNow.some((m) => m.key === key && m.active);
  }

  /**
   * For a write that needs the module, inside its transaction: 403 module_inactive unless the module
   * is on, and a share lock on its row keeps it on until the write commits. A module turned off
   * meanwhile waits for the write, or, turned off first, refuses it: the route guard alone reads
   * the state before the write's transaction opens.
   * Every writer locks in one order, shops, shop_modules, customers, products, so none deadlock:
   * the key share lock on the shop is the one its rows' foreign keys take later anyway, and it
   * waits for a module change (setActive, reorder) holding the shop for update.
   */
  async lockActive(tx: Tx, shopId: string, key: string): Promise<void> {
    await tx.select({ id: shops.id }).from(shops).where(eq(shops.id, shopId)).for('key share');
    const [row] = await tx
      .select({ active: shopModules.active })
      .from(shopModules)
      .where(and(eq(shopModules.shopId, shopId), eq(shopModules.moduleKey, key)))
      .for('share');
    if (!row?.active) throw new ApiError(403, 'module_inactive', `The ${key} module is not active for this shop`);
  }

  /**
   * Turns a module on (it goes last) or off (the others close the gap). Each change is dated (a
   * Polar event by its own time, any other by now) and a change older than the last one recorded
   * is ignored, even when it would change nothing: a late, older event must not win later.
   * Subscriptions never switch an included module. Publishes only when something changed.
   * once, if given, runs first in the same transaction: false means the change was already made
   * (a duplicate) and nothing happens; a change that fails undoes what once wrote.
   */
  async setActive(
    shopId: string,
    key: string,
    active: boolean,
    source: Source,
    eventAt?: Date,
    once?: (tx: Tx) => Promise<boolean>
  ): Promise<ShopModule[]> {
    const charges = await this.charges();
    return withShop(this.db, shopId, async (tx) => {
      if (once && !(await once(tx))) return this.read(tx, shopId, charges);
      await this.lockShop(tx, shopId, true);
      const before = await this.read(tx, shopId, charges);
      const current = before.find((m) => m.key === key);
      if (!current) throw new ApiError(404, 'not_found', `No module ${key}`);
      if (source === 'subscription' && current.included) return before;
      const at = eventAt ?? new Date();
      const [row] = await tx.select().from(shopModules).where(and(eq(shopModules.shopId, shopId), eq(shopModules.moduleKey, key)));
      if (row?.eventAt && row.eventAt > at) return before;
      if (current.active === active) {
        await tx
          .insert(shopModules)
          .values({ shopId, moduleKey: key, position: before.length, active, source, eventAt: at })
          .onConflictDoUpdate({ target: [shopModules.shopId, shopModules.moduleKey], set: { eventAt: at } });
        return before;
      }

      const actives: string[] = before.filter((m) => m.active && m.key !== key).map((m) => m.key);
      if (active) actives.push(key);
      const state = { active, source, eventAt: at, updatedAt: new Date() };
      await tx
        .insert(shopModules)
        .values({ shopId, moduleKey: key, position: actives.length || 1, ...state })
        .onConflictDoUpdate({ target: [shopModules.shopId, shopModules.moduleKey], set: state });
      await this.savePositions(tx, shopId, actives);
      return this.publish(tx, shopId, charges);
    });
  }

  /** keys: every module once, active ones first, in the new order. */
  async reorder(shopId: string, keys: unknown): Promise<ShopModule[]> {
    const charges = await this.charges();
    return withShop(this.db, shopId, async (tx) => {
      await this.lockShop(tx, shopId, true);
      const before = await this.read(tx, shopId, charges);
      const actives: string[] = before.filter((m) => m.active).map((m) => m.key);
      const valid =
        Array.isArray(keys) &&
        keys.length === before.length &&
        new Set(keys).size === keys.length &&
        before.every((m) => keys.includes(m.key)) &&
        keys.slice(0, actives.length).every((k) => actives.includes(k));
      if (!valid) throw new ApiError(422, 'invalid', 'List every module once, active modules first');
      await this.savePositions(tx, shopId, (keys as string[]).slice(0, actives.length));
      return this.publish(tx, shopId, charges);
    });
  }

  private async read(tx: Tx, shopId: string, charges: Charges): Promise<ShopModule[]> {
    const rows = await tx
      .select({
        key: modules.key,
        name: modules.name,
        included: modules.included,
        priceFcfa: modules.priceFcfa,
        active: shopModules.active,
        position: shopModules.position,
        source: shopModules.source,
      })
      .from(modules)
      .leftJoin(shopModules, and(eq(shopModules.moduleKey, modules.key), eq(shopModules.shopId, shopId)));
    const active = rows.filter((r) => r.active).sort((a, b) => a.position! - b.position!);
    const inactive = rows.filter((r) => !r.active).sort(byDefaultOrder);
    return [...active, ...inactive].map((r, i) => ({
      key: r.key as ShopModule['key'],
      name: r.name,
      included: r.included,
      active: r.active === true,
      position: i + 1,
      priceFcfa: r.priceFcfa,
      charged: charges.get(r.key) ?? null,
      // A module never switched on for this shop is obtained by subscription, unless included.
      source: r.source ?? (r.included ? 'included' : 'subscription'),
    }));
  }

  /** Serializes changes per shop, and answers 404 for a shop that does not exist. */
  private async lockShop(tx: Tx, shopId: string, forUpdate: boolean): Promise<void> {
    const query = tx.select({ id: shops.id }).from(shops).where(eq(shops.id, shopId));
    const [shop] = forUpdate ? await query.for('update') : await query;
    if (!shop) throw new NoSuchShop();
  }

  private async savePositions(tx: Tx, shopId: string, activeKeys: string[]): Promise<void> {
    for (const [i, key] of activeKeys.entries()) {
      await tx
        .update(shopModules)
        .set({ position: i + 1, updatedAt: new Date() })
        .where(and(eq(shopModules.shopId, shopId), eq(shopModules.moduleKey, key)));
    }
  }

  /**
   * What Polar charges per month for each module for sale, read before the transaction opens
   * (a network call, bounded and cached by ChargeCache). A price Polar does not give shows no amount.
   */
  private async charges(): Promise<Charges> {
    const products = await this.db.select({ key: modules.key, productId: modules.polarProductId }).from(modules);
    const entries = await Promise.all(
      products
        .filter((p) => p.productId)
        .map(async (p) => [p.key, await this.prices.get(p.productId!)] as const)
    );
    return new Map(entries);
  }

  private async publish(tx: Tx, shopId: string, charges: Charges): Promise<ShopModule[]> {
    const after = await this.read(tx, shopId, charges);
    await this.events.publish({ v: 1, type: 'modules.changed', shopId, modules: after, emittedAt: new Date().toISOString() }, tx);
    return after;
  }
}
