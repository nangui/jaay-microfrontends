import { Controller, Get, Inject, Query } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Auth, Roles, type AuthContext } from '../auth/roles.js';
import { DB, type Db } from '../db/client.js';
import { withPlatform } from '../db/tenant.js';
import { decodeCursor, page, parseLimit, type Key } from './keyset.js';

const UTC_TEXT = `'YYYY-MM-DD"T"HH24:MI:SS.US'`;
const SALE_ID = /^\d{1,19}$/;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface Row {
  at: string;
  [column: string]: unknown;
}

/** The public demo account sees the seeded showcase shops only (p is the joined shops row). */
const demoOnly = (auth: AuthContext) => (auth.role === 'demo' ? sql`p.demo` : sql`true`);

const withKey = <T extends Row>(rows: T[]) =>
  rows.map(({ at, ...row }) => ({ ...row, key: { at, id: String(row.id) } as Key }));

/** Back-office lists for the super-admin and the demo account. */
@Controller('admin')
@Roles('super_admin', 'demo')
export class PagesController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get('sales')
  sales(@Auth() auth: AuthContext, @Query('cursor') cursor?: string, @Query('limit') rawLimit?: string) {
    const limit = parseLimit(rawLimit);
    const after = decodeCursor(cursor, SALE_ID);
    return withPlatform(this.db, async (tx) => {
      const { rows } = await tx.execute<Row>(sql`
        select s.id::text as "id", s.shop_id as "shopId", p.name as "shopName", s.total_fcfa as "totalFcfa",
               s.created_at as "createdAt", to_char(s.created_at at time zone 'UTC', ${sql.raw(UTC_TEXT)}) as "at"
        from sales s join shops p on p.id = s.shop_id
        where ${demoOnly(auth)}
        ${after ? sql`and (s.created_at, s.id) < (${after.at}::timestamp at time zone 'UTC', ${after.id}::bigint)` : sql``}
        order by s.created_at desc, s.id desc
        limit ${limit + 1}`);
      const result = page(withKey(rows), limit);
      return { ...result, items: result.items.map((i) => ({ ...i, createdAt: new Date(i.createdAt as string).toISOString() })) };
    });
  }

  @Get('users')
  users(@Auth() auth: AuthContext, @Query('cursor') cursor?: string, @Query('limit') rawLimit?: string) {
    const limit = parseLimit(rawLimit);
    const after = decodeCursor(cursor, USER_ID);
    return withPlatform(this.db, async (tx) => {
      const { rows } = await tx.execute<Row>(sql`
        select u.id as "id", u.role as "role", u.shop_id as "shopId", p.name as "shopName", u.login as "login",
               to_char(u.created_at at time zone 'UTC', ${sql.raw(UTC_TEXT)}) as "at"
        from users u left join shops p on p.id = u.shop_id
        where ${demoOnly(auth)}
        ${after ? sql`and (u.created_at, u.id) < (${after.at}::timestamp at time zone 'UTC', ${after.id}::uuid)` : sql``}
        order by u.created_at desc, u.id desc
        limit ${limit + 1}`);
      return page(withKey(rows), limit);
    });
  }
}
