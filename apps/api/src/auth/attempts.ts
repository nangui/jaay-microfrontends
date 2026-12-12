import { Inject, Injectable } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { sql } from 'drizzle-orm';
import { DB, type Db } from '../db/client.js';
import { ApiError } from '../http/api-error.js';

/** How many attempts a key may make within its window. */
interface Limit {
  max: number;
  minutes: number;
}

// Failed logins: per account, against guessing one password; per address, wide enough for the
// many phones that share one mobile network address. Signups: per address, against bulk shops.
export const LIMITS = {
  login: { max: 10, minutes: 15 },
  loginIp: { max: 100, minutes: 15 },
  signupIp: { max: 20, minutes: 60 },
} satisfies Record<string, Limit>;

/**
 * The caller's public address, or null when unknown. Only on Vercel, whose x-vercel-forwarded-for
 * a client cannot set; elsewhere (local, tests) the address limits are off.
 */
export function clientIp(req: IncomingMessage): string | null {
  if (!process.env.VERCEL) return null;
  const header = req.headers['x-vercel-forwarded-for'];
  const ip = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim();
  return ip || null;
}

const tooMany = () => new ApiError(429, 'too_many_attempts', 'Too many attempts, try again later');

/**
 * Attempt counters in Postgres (auth_attempts): one row per key, a fixed window that restarts
 * once it has passed. Shared by every API instance; the table holds no shop data.
 */
@Injectable()
export class Attempts {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** 429 if any key has used up its window. */
  async refuseIfBlocked(keys: [string, Limit][]): Promise<void> {
    for (const [key, limit] of keys) {
      const { rows } = await this.db.execute<{ n: number }>(sql`
        select count as n from auth_attempts
        where key = ${key} and window_start > now() - make_interval(mins => ${limit.minutes})`);
      if ((rows[0]?.n ?? 0) >= limit.max) throw tooMany();
    }
  }

  /** Counts one attempt for each key. */
  async count(keys: [string, Limit][]): Promise<void> {
    for (const [key, limit] of keys) {
      await this.db.execute(sql`
        insert into auth_attempts (key, window_start, count) values (${key}, now(), 1)
        on conflict (key) do update set
          count = case when auth_attempts.window_start > now() - make_interval(mins => ${limit.minutes})
                       then auth_attempts.count + 1 else 1 end,
          window_start = case when auth_attempts.window_start > now() - make_interval(mins => ${limit.minutes})
                              then auth_attempts.window_start else now() end`);
    }
  }

  /** Forgets a key, e.g. an account after a good password. */
  async clear(key: string): Promise<void> {
    await this.db.execute(sql`delete from auth_attempts where key = ${key}`);
  }
}
