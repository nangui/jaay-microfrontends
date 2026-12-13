import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DB, type Db } from '../db/client.js';
import { creditEntries, customers } from '../db/schema.js';
import { withShop, type Tx } from '../db/tenant.js';
import { ApiError, idempotencyMismatch } from '../http/api-error.js';
import { ModulesService } from '../modules/modules.service.js';

export interface CreditAccount {
  customerId: string;
  name: string;
  phone: string | null;
  balanceFcfa: number;
  lastEntryAt: string | null;
}

const entryColumns = {
  id: creditEntries.id,
  kind: creditEntries.kind,
  amountFcfa: creditEntries.amountFcfa,
  saleId: creditEntries.saleId,
  createdBy: creditEntries.createdBy,
  createdAt: creditEntries.createdAt,
};
type EntryRow = { id: string; kind: 'purchase' | 'repayment'; amountFcfa: number; saleId: bigint | null; createdBy: string | null; createdAt: Date };
const toEntry = (row: EntryRow) => ({ ...row, saleId: row.saleId === null ? null : String(row.saleId), createdAt: row.createdAt.toISOString() });

/** What a customer owes: purchases minus repayments, over the rows of credit_entries selected. */
const balanceSum = () =>
  sql`coalesce(sum(case when ${creditEntries.kind} = 'purchase' then ${creditEntries.amountFcfa} else -${creditEntries.amountFcfa} end), 0)`.mapWith(Number);
const noSuchCustomer = () => new ApiError(404, 'not_found', 'No such customer');
// Accents sort with their letter, case ignored, whatever the database collation.
const byName = new Intl.Collator('fr', { sensitivity: 'base' });

/** The customer ledger. Every method runs in one shop's transaction: row level security applies. */
@Injectable()
export class CreditService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly modules: ModulesService
  ) {}

  /** Every customer with what they owe, largest balance first, and the total owed. */
  async accounts(shopId: string): Promise<{ accounts: CreditAccount[]; totalFcfa: number }> {
    const rows = await withShop(this.db, shopId, (tx) =>
      tx
        .select({
          customerId: customers.id,
          name: customers.name,
          phone: customers.phone,
          balance: balanceSum(),
          lastEntryAt: sql<Date | null>`max(${creditEntries.createdAt})`.mapWith(creditEntries.createdAt),
        })
        .from(customers)
        .leftJoin(creditEntries, eq(creditEntries.customerId, customers.id))
        .where(eq(customers.shopId, shopId))
        .groupBy(customers.id)
    );
    const accounts = rows
      .map((r) => ({ customerId: r.customerId, name: r.name, phone: r.phone, balanceFcfa: r.balance, lastEntryAt: r.lastEntryAt?.toISOString() ?? null }))
      .sort((a, b) => b.balanceFcfa - a.balanceFcfa || byName.compare(a.name, b.name) || a.customerId.localeCompare(b.customerId));
    return { accounts, totalFcfa: accounts.reduce((sum, a) => sum + a.balanceFcfa, 0) };
  }

  async createCustomer(shopId: string, name: string, phone: string | null): Promise<CreditAccount> {
    const [row] = await withShop(this.db, shopId, (tx) =>
      tx.insert(customers).values({ shopId, name, phone }).returning({ customerId: customers.id, name: customers.name, phone: customers.phone })
    );
    return { ...row, balanceFcfa: 0, lastEntryAt: null };
  }

  /** Most recent first. 404 for a customer of another shop. */
  async entries(shopId: string, customerId: string) {
    return withShop(this.db, shopId, async (tx) => {
      const [found] = await tx.select({ id: customers.id }).from(customers).where(this.mine(shopId, customerId));
      if (!found) throw noSuchCustomer();
      const rows = await tx
        .select(entryColumns)
        .from(creditEntries)
        .where(eq(creditEntries.customerId, customerId))
        .orderBy(desc(creditEntries.createdAt), desc(creditEntries.id));
      return { entries: rows.map(toEntry) };
    });
  }

  /**
   * A repayment, at most the balance. The same key again answers the first entry (created: false),
   * even after credit was turned off; with another customer or amount it is idempotency_mismatch.
   */
  async repay(shopId: string, userId: string, customerId: string, key: string, amountFcfa: number) {
    return withShop(this.db, shopId, async (tx) => {
      const replay = async () => {
        const [found] = await tx
          .select({ ...entryColumns, customerId: creditEntries.customerId })
          .from(creditEntries)
          .where(and(eq(creditEntries.shopId, shopId), eq(creditEntries.idempotencyKey, key)));
        if (!found) return null;
        const { customerId: recordedFor, ...entry } = found;
        if (recordedFor !== customerId || entry.amountFcfa !== amountFcfa) throw idempotencyMismatch();
        return { entry: toEntry(entry), created: false };
      };
      const already = await replay();
      if (already) return already;
      await this.modules.lockActive(tx, shopId, 'credit');
      const balance = await this.lockBalance(tx, shopId, customerId);
      // A retry sent at the same time waited on the customer above: the first one is recorded now.
      const meanwhile = await replay();
      if (meanwhile) return meanwhile;
      if (amountFcfa > balance) throw new ApiError(422, 'exceeds_balance', 'A repayment is at most what the customer owes');
      const [entry] = await tx
        .insert(creditEntries)
        .values({ shopId, customerId, kind: 'repayment', amountFcfa, idempotencyKey: key, createdBy: userId })
        .onConflictDoNothing({ target: [creditEntries.shopId, creditEntries.idempotencyKey] })
        .returning(entryColumns);
      // The same key taken meanwhile by a repayment to another customer: a mismatch.
      if (!entry) return (await replay())!;
      return { entry: toEntry(entry), created: true };
    });
  }

  /**
   * For a sale on credit, inside the sale's transaction, before anything else of it is written:
   * the module must be on (and stays on until the sale commits) and the customer of this shop.
   */
  async lockForSale(tx: Tx, shopId: string, customerId: string): Promise<void> {
    await this.modules.lockActive(tx, shopId, 'credit');
    await this.lockBalance(tx, shopId, customerId);
  }

  /** The sale's debt, in the sale's transaction: written with it or not at all, once per sale. */
  async addPurchase(tx: Tx, shopId: string, userId: string, customerId: string, saleId: bigint, amountFcfa: number): Promise<void> {
    await tx.insert(creditEntries).values({ shopId, customerId, kind: 'purchase', amountFcfa, saleId, createdBy: userId });
  }

  /**
   * Locks the customer until the transaction ends, so two writes to one ledger take turns, and
   * reads what they owe. 404 for a customer of another shop.
   */
  private async lockBalance(tx: Tx, shopId: string, customerId: string): Promise<number> {
    const [found] = await tx.select({ id: customers.id }).from(customers).where(this.mine(shopId, customerId)).for('update');
    if (!found) throw noSuchCustomer();
    const [{ balance }] = await tx
      .select({ balance: balanceSum() })
      .from(creditEntries)
      .where(eq(creditEntries.customerId, customerId));
    return balance;
  }

  private mine(shopId: string, customerId: string) {
    return and(eq(customers.id, customerId), eq(customers.shopId, shopId));
  }
}
