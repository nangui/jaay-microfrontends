// Demo data: three shops with 120,000 sales and ten products each, two customers on credit at
// Boutique Ndiaye, a super-admin, a read-only demo account and Boutique Ndiaye's manager.
// Runs as the app role in platform mode, so row level security stays on. Safe to run twice.
import { pathToFileURL } from 'node:url';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { hashPassword } from '../src/auth/password.js';
import { createDb, createPool, type Db } from '../src/db/client.js';
import { creditEntries, customers, modules, products, shopModules, shops, users } from '../src/db/schema.js';
import { withPlatform } from '../src/db/tenant.js';

export interface SeedOptions {
  salesPerShop: number;
  adminPassword: string;
  demoPassword: string;
  managerPassword: string;
  polarCreditProductId?: string;
}

const SHOPS = ['Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché'];

/** Ten products per demo shop, two of them at or below their alert threshold. */
const PRODUCTS: [name: string, priceFcfa: number, stock: number, alertAt: number][] = [
  ['Riz parfumé 5 kg', 4500, 3, 5],
  ['Huile 1 L', 1300, 24, 6],
  ['Sucre 1 kg', 800, 40, 10],
  ['Lait en poudre 400 g', 2500, 2, 4],
  ['Thé vert 100 g', 600, 35, 8],
  ['Café Touba 250 g', 1500, 18, 5],
  ['Savon de Marseille', 400, 60, 12],
  ['Eau minérale 1,5 L', 350, 48, 12],
  ['Bouillon cube (boîte)', 1000, 15, 4],
  ['Pain de mie', 900, 10, 3],
];

/** The ledger of the mockup (docs/design/maquettes.html) before the demo's sale on credit: 17 500 FCFA owed, entry by entry, days ago. */
const LEDGER_SHOP = 'Boutique Ndiaye';
const LEDGER: [name: string, entries: [kind: 'purchase' | 'repayment', amountFcfa: number, daysAgo: number][]][] = [
  ['Fatou Diop', [['purchase', 12_500, 3]]],
  ['Moussa Sarr', [['purchase', 10_000, 20], ['repayment', 5_000, 6]]],
];

/** Seeded passwords: longer than the 8 characters signup asks of shops. */
const MIN_PLATFORM_PASSWORD = 12;

/** The demo shop's manager: signs in to Boutique Ndiaye in the mobile apps and can write there (sales, credit). */
const MANAGER_LOGIN = 'gerant.ndiaye@jaay.example';

export async function seed(db: Db, options: SeedOptions): Promise<void> {
  if ([options.adminPassword, options.demoPassword, options.managerPassword].some((p) => !p || p.length < MIN_PLATFORM_PASSWORD)) {
    throw new Error(`Seeded passwords need at least ${MIN_PLATFORM_PASSWORD} characters`);
  }
  const managerHash = await hashPassword(options.managerPassword);
  const accounts: { login: string; role: 'super_admin' | 'demo' | 'manager'; shopId: string | null; passwordHash: string }[] = [
    { login: 'admin@jaay.example', role: 'super_admin', shopId: null, passwordHash: await hashPassword(options.adminPassword) },
    { login: 'demo@jaay.example', role: 'demo', shopId: null, passwordHash: await hashPassword(options.demoPassword) },
  ];
  await withPlatform(db, async (tx) => {
    if (options.polarCreditProductId) {
      await tx.update(modules).set({ polarProductId: options.polarCreditProductId }).where(eq(modules.key, 'credit'));
    }
    // Demo shops are known by their flag: a real shop may carry the same name and stays real.
    const existing = new Set(
      (await tx.select({ name: shops.name }).from(shops).where(and(inArray(shops.name, SHOPS), eq(shops.demo, true)))).map((s) => s.name)
    );
    for (const name of SHOPS.filter((n) => !existing.has(n))) {
      const [shop] = await tx.insert(shops).values({ name, demo: true }).returning({ id: shops.id });
      await tx.insert(shopModules).values([
        { shopId: shop.id, moduleKey: 'till', active: true, position: 1, source: 'included' },
        { shopId: shop.id, moduleKey: 'catalog', active: true, position: 2, source: 'included' },
      ]);
      // Spread over the last 90 days, between 500 and 50,000 FCFA
      await tx.execute(sql`
        insert into sales (shop_id, total_fcfa, created_at)
        select ${shop.id}::uuid, 500 + floor(random() * 49500)::int, now() - random() * interval '90 days'
        from generate_series(1, ${options.salesPerShop})`);
    }
    // Every demo shop without a catalog gets one, including those seeded before products existed.
    const demoShops = await tx.select({ id: shops.id }).from(shops).where(and(inArray(shops.name, SHOPS), eq(shops.demo, true)));
    for (const shop of demoShops) {
      const [stocked] = await tx.select({ id: products.id }).from(products).where(eq(products.shopId, shop.id)).limit(1);
      if (stocked) continue;
      await tx.insert(products).values(PRODUCTS.map(([name, priceFcfa, stock, alertAt]) => ({ shopId: shop.id, name, priceFcfa, stock, alertAt })));
    }
    // The demo ledger, once: a shop that already has customers keeps them as they are.
    const [ledgerShop] = await tx.select({ id: shops.id }).from(shops).where(and(eq(shops.name, LEDGER_SHOP), eq(shops.demo, true)));
    const [hasCustomers] = ledgerShop ? await tx.select({ id: customers.id }).from(customers).where(eq(customers.shopId, ledgerShop.id)).limit(1) : [];
    if (ledgerShop && !hasCustomers) {
      for (const [name, entries] of LEDGER) {
        const [c] = await tx.insert(customers).values({ shopId: ledgerShop.id, name }).returning({ id: customers.id });
        await tx.insert(creditEntries).values(
          entries.map(([kind, amountFcfa, daysAgo]) => ({ shopId: ledgerShop.id, customerId: c.id, kind, amountFcfa, createdAt: sql`now() - ${daysAgo} * interval '1 day'` }))
        );
      }
    }
    if (!ledgerShop) throw new Error(`${LEDGER_SHOP} is missing: no demo shop for ${MANAGER_LOGIN}`);
    accounts.push({ login: MANAGER_LOGIN, role: 'manager', shopId: ledgerShop.id, passwordHash: managerHash });
    // Running the seed again sets the passwords given (rotation), only on the accounts it made: same role, same shop.
    await tx
      .insert(users)
      .values(accounts)
      .onConflictDoUpdate({
        target: users.login,
        set: { passwordHash: sql`excluded.password_hash` },
        setWhere: sql`${users.role} = excluded.role and ${users.shopId} is not distinct from excluded.shop_id`,
      });
    const found = await tx
      .select({ login: users.login, role: users.role, shopId: users.shopId })
      .from(users)
      .where(inArray(users.login, accounts.map((a) => a.login)));
    for (const account of accounts) {
      if (!found.some((u) => u.login === account.login && u.role === account.role && u.shopId === account.shopId)) {
        throw new Error(`${account.login} belongs to another account: free it before seeding`);
      }
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SEED_ADMIN_PASSWORD, SEED_DEMO_PASSWORD, SEED_MANAGER_PASSWORD, POLAR_PRODUCT_CREDIT_ID } = process.env;
  if (!SEED_ADMIN_PASSWORD || !SEED_DEMO_PASSWORD || !SEED_MANAGER_PASSWORD) {
    throw new Error('Set SEED_ADMIN_PASSWORD, SEED_DEMO_PASSWORD and SEED_MANAGER_PASSWORD');
  }
  const pool = createPool();
  await seed(createDb(pool), {
    salesPerShop: 40_000,
    adminPassword: SEED_ADMIN_PASSWORD,
    demoPassword: SEED_DEMO_PASSWORD,
    managerPassword: SEED_MANAGER_PASSWORD,
    polarCreditProductId: POLAR_PRODUCT_CREDIT_ID || undefined,
  });
  await pool.end();
}
