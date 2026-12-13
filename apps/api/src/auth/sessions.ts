import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, eq, isNull, lt, sql } from 'drizzle-orm';
import { DB, type Db } from '../db/client.js';
import { sessions } from '../db/schema.js';
import { asPlatform, type Tx } from '../db/tenant.js';

const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Refresh tokens: 32 random bytes, base64url, stored as SHA-256 only. Each use hands out a new
 * token of the same family and marks the old one used; a used token sent again means two holders
 * (theft, most likely), so the whole family is revoked. A family ends 30 days after sign-in,
 * however often it rotates. Not rate-limited: a token is 256 random
 * bits, so guessing one is out of reach.
 */
@Injectable()
export class Sessions {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** A new family, at sign-in. Also forgets this user's expired tokens. */
  async issue(userId: string): Promise<string> {
    await this.db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, sql`now()`)));
    return this.insert(this.db, userId, randomUUID(), new Date(Date.now() + REFRESH_TTL_MS));
  }

  /**
   * The next token of the family, or null when the token is unknown, expired, revoked or already
   * used. `load` reads what the caller needs about the user in the same transaction, which sees
   * every shop: null (no such user) refuses the rotation, and a throw rolls it back, so the token
   * sent still works.
   */
  async rotate<T>(token: string, load: (tx: Tx, userId: string) => Promise<T | null>): Promise<{ loaded: T; refreshToken: string } | null> {
    // The revocation must commit even though the call fails: decided inside, thrown outside.
    return this.db.transaction(async (tx) => {
      // FOR UPDATE: two refreshes with the same token queue here; the second sees it used.
      const [row] = await tx.select().from(sessions).where(eq(sessions.tokenHash, hash(token))).for('update');
      if (!row || row.revokedAt) return null;
      if (row.usedAt) {
        await this.revokeFamily(row.familyId, tx);
        return null;
      }
      if (Math.min(row.expiresAt.getTime(), row.familyExpiresAt.getTime()) <= Date.now()) return null;
      await asPlatform(tx);
      const loaded = await load(tx, row.userId);
      if (loaded === null) return null;
      await tx.update(sessions).set({ usedAt: sql`now()` }).where(eq(sessions.id, row.id));
      return { loaded, refreshToken: await this.insert(tx, row.userId, row.familyId, row.familyExpiresAt) };
    });
  }

  /**
   * Logout: revokes the token's family. Says nothing about whether the token existed. FOR UPDATE
   * waits for a rotation of the same token to commit, so the token it handed out is revoked too.
   */
  async revoke(token: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select({ familyId: sessions.familyId }).from(sessions).where(eq(sessions.tokenHash, hash(token))).for('update');
      if (row) await this.revokeFamily(row.familyId, tx);
    });
  }

  async revokeFamily(familyId: string, tx: Pick<Db, 'update'> = this.db): Promise<void> {
    await tx.update(sessions).set({ revokedAt: sql`now()` }).where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)));
  }

  private async insert(tx: Pick<Db, 'insert'>, userId: string, familyId: string, familyExpiresAt: Date): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Math.min(Date.now() + REFRESH_TTL_MS, familyExpiresAt.getTime()));
    await tx.insert(sessions).values({ userId, familyId, tokenHash: hash(token), expiresAt, familyExpiresAt });
    return token;
  }
}
