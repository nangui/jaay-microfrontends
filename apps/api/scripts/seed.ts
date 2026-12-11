// Demo data: three shops with 120,000 sales, a super-admin and a read-only demo account.
// Runs as the app role in platform mode, so row level security stays on. Safe to run twice.
import { pathToFileURL } from 'node:url';
import { eq, inArray, sql } from 'drizzle-orm';
import { hashPassword } from '../src/auth/password.js';
import { createDb, createPool, type Db } from '../src/db/client.js';
import { modules, shopModules, shops, users } from '../src/db/schema.js';
import { withPlatform } from '../src/db/tenant.js';

export interface SeedOptions {
  salesPerShop: number;
  adminPassword: string;
  demoPassword: string;
  polarCreditProductId?: string;
}

const SHOPS = ['Boutique Ndiaye', 'Épicerie Sarr', 'Pharmacie du Marché'];

export async function seed(db: Db, options: SeedOptions): Promise<void> {
  const accounts = [
    { login: 'admin@jaay.example', role: 'super_admin' as const, passwordHash: await hashPassword(options.adminPassword) },
    { login: 'demo@jaay.example', role: 'demo' as const, passwordHash: await hashPassword(options.demoPassword) },
  ];
  await withPlatform(db, async (tx) => {
    if (options.polarCreditProductId) {
      await tx.update(modules).set({ polarProductId: options.polarCreditProductId }).where(eq(modules.key, 'credit'));
    }
    const existing = new Set((await tx.select({ name: shops.name }).from(shops).where(inArray(shops.name, SHOPS))).map((s) => s.name));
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
    await tx.insert(users).values(accounts).onConflictDoNothing({ target: users.login });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SEED_ADMIN_PASSWORD, SEED_DEMO_PASSWORD, POLAR_PRODUCT_CREDIT_ID } = process.env;
  if (!SEED_ADMIN_PASSWORD || !SEED_DEMO_PASSWORD) throw new Error('Set SEED_ADMIN_PASSWORD and SEED_DEMO_PASSWORD');
  const pool = createPool();
  await seed(createDb(pool), {
    salesPerShop: 40_000,
    adminPassword: SEED_ADMIN_PASSWORD,
    demoPassword: SEED_DEMO_PASSWORD,
    polarCreditProductId: POLAR_PRODUCT_CREDIT_ID || undefined,
  });
  await pool.end();
}
