import { sql } from 'drizzle-orm';
import { bigint, bigserial, boolean, check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

// Row level security and the app role's grants are in drizzle/0001_rls.sql.

export const userRole = pgEnum('user_role', ['super_admin', 'demo', 'manager', 'cashier']);
export const moduleSource = pgEnum('module_source', ['included', 'subscription', 'admin']);
export const salePayment = pgEnum('sale_payment', ['cash', 'credit']);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const shops = pgTable('shops', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull(),
  // Seeded showcase shops: the only ones the public demo account can see.
  demo: boolean('demo').notNull().default(false),
  // IANA zone the shop's days are counted in (sales of the day).
  timeZone: text('time_zone').notNull().default('Africa/Dakar'),
  createdAt: createdAt(),
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  // null for platform roles (super_admin, demo)
  shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'cascade' }),
  role: userRole('role').notNull(),
  login: text('login').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: createdAt(),
});

export const modules = pgTable('modules', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  included: boolean('included').notNull(),
  priceFcfa: integer('price_fcfa'),
  polarProductId: text('polar_product_id'),
});

export const shopModules = pgTable(
  'shop_modules',
  {
    shopId: uuid('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
    moduleKey: text('module_key').notNull().references(() => modules.key),
    active: boolean('active').notNull().default(false),
    position: integer('position').notNull(),
    source: moduleSource('source').notNull(),
    // time of the payment event that set the current state; older events are ignored
    eventAt: timestamp('event_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.moduleKey] })]
);

export const webhookEvents = pgTable('webhook_events', {
  webhookId: text('webhook_id').primaryKey(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Login and signup attempt counters (auth/attempts.ts); no shop data, so no RLS. */
export const authAttempts = pgTable('auth_attempts', {
  key: text('key').primaryKey(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  count: integer('count').notNull(),
});

/**
 * Refresh tokens (auth/sessions.ts), stored as SHA-256 only. Read before any shop is known, so
 * no RLS: the API only ever reaches a row through the hash of a token its holder sent.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    // Every token rotated from one sign-in shares it; a replayed token revokes them all.
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // Set at sign-in, copied on rotation: no token of the family outlives it.
    familyExpiresAt: timestamp('family_expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_family').on(t.familyId), index('sessions_user').on(t.userId)]
);

export const sales = pgTable(
  'sales',
  {
    id: bigserial('id', { mode: 'bigint' }).primaryKey(),
    shopId: uuid('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
    totalFcfa: integer('total_fcfa').notNull(),
    payment: salePayment('payment').notNull().default('cash'),
    // The customer of a sale on credit; its table and foreign key come with the credit module.
    customerId: uuid('customer_id'),
    // Chosen by the till for one cart and sent again on a retry: the sale is recorded once.
    // Null for sales recorded before the till (seeded history).
    idempotencyKey: uuid('idempotency_key'),
    createdAt: createdAt(),
  },
  (t) => [
    index('sales_created_id').on(t.createdAt.desc(), t.id.desc()),
    index('sales_shop_created').on(t.shopId, t.createdAt),
    uniqueIndex('sales_shop_idempotency_key').on(t.shopId, t.idempotencyKey),
  ]
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    shopId: uuid('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    priceFcfa: integer('price_fcfa').notNull(),
    stock: integer('stock').notNull().default(0),
    // Restock once stock <= alert_at.
    alertAt: integer('alert_at').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index('products_shop').on(t.shopId),
    // The last guard: whatever the API does, a stock never goes below zero.
    check('products_stock_not_negative', sql`${t.stock} >= 0`),
    check('products_price_not_negative', sql`${t.priceFcfa} >= 0`),
    check('products_alert_not_negative', sql`${t.alertAt} >= 0`),
  ]
);

/** The lines of a till sale, at the price read from the catalog when it was sold. */
export const saleItems = pgTable(
  'sale_items',
  {
    saleId: bigint('sale_id', { mode: 'bigint' }).notNull().references(() => sales.id, { onDelete: 'cascade' }),
    // Copied from the sale, for row level security.
    shopId: uuid('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').notNull().references(() => products.id),
    quantity: integer('quantity').notNull(),
    unitPriceFcfa: integer('unit_price_fcfa').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.saleId, t.productId] }),
    check('sale_items_quantity_positive', sql`${t.quantity} >= 1`),
    check('sale_items_price_not_negative', sql`${t.unitPriceFcfa} >= 0`),
  ]
);

export const wsPresence = pgTable(
  'ws_presence',
  {
    instanceId: text('instance_id').notNull(),
    shopId: uuid('shop_id').notNull().references(() => shops.id, { onDelete: 'cascade' }),
    connections: integer('connections').notNull(),
    seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.instanceId, t.shopId] })]
);
