import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { MODULE_ORDER } from '../modules/modules.service.js';
import { DB, type Db } from '../db/client.js';
import { modules, shopModules, shops, users } from '../db/schema.js';
import { withPlatform, withShop, type Tx } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { Attempts, LIMITS } from './attempts.js';
import { normalizeLogin } from './login.js';
import { hashPassword, verifyPassword } from './password.js';
import type { AuthContext } from './roles.js';
import { Sessions } from './sessions.js';
import { issueAccess } from './token.js';

export interface SessionUser {
  id: string;
  role: AuthContext['role'];
  shopId: string | null;
  shopName: string | null;
  login: string;
}

const text = (value: unknown, min: number, max: number) =>
  typeof value === 'string' && value.trim().length >= min && value.length <= max ? value.trim() : null;

function credentials(body: Record<string, unknown>) {
  const login = typeof body?.login === 'string' && body.login.length <= 120 ? normalizeLogin(body.login) : null;
  const password = typeof body?.password === 'string' && body.password.length >= 8 && body.password.length <= 200 ? body.password : null;
  return { login, password };
}

/** A unique violation on users.login becomes 409 login_taken. */
async function loginMustBeFree<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if ((err as { cause?: { code?: string } }).cause?.code === '23505') {
      throw new ApiError(409, 'login_taken', 'This e-mail or phone already has an account');
    }
    throw err;
  }
}

// Compared against when the login is unknown, so both failures take as long.
let dummyHash: Promise<string> | undefined;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly attempts: Attempts,
    private readonly sessions: Sessions
  ) {}

  async signup(body: Record<string, unknown>, ip: string | null = null) {
    if (ip) {
      const keys: [string, typeof LIMITS.signupIp][] = [[`signup-ip:${ip}`, LIMITS.signupIp]];
      await this.attempts.refuseIfBlocked(keys);
      await this.attempts.count(keys);
    }
    const shopName = text(body?.shopName, 2, 80);
    const { login, password } = credentials(body);
    if (!shopName || !login || !password) {
      throw new ApiError(422, 'invalid', 'Shop name (2 to 80), e-mail or phone, password (8 to 200) are required');
    }
    const passwordHash = await hashPassword(password);
    const shopId = randomUUID();
    const userId = randomUUID();
    await loginMustBeFree(() =>
      withShop(this.db, shopId, async (tx) => {
        await tx.insert(shops).values({ id: shopId, name: shopName });
        await tx.insert(users).values({ id: userId, shopId, role: 'manager', login, passwordHash });
        const included = (await tx.select().from(modules).where(eq(modules.included, true)))
          .map((m) => m.key)
          .sort((a, b) => MODULE_ORDER.indexOf(a) - MODULE_ORDER.indexOf(b));
        await tx.insert(shopModules).values(
          included.map((moduleKey, i) => ({ shopId, moduleKey, active: true, position: i + 1, source: 'included' as const }))
        );
      })
    );
    return this.session({ id: userId, role: 'manager', shopId, shopName, login });
  }

  /** A manager adds a cashier to their own shop. */
  async createCashier(shopId: string, body: Record<string, unknown>): Promise<SessionUser> {
    const { login, password } = credentials(body);
    if (!login || !password) throw new ApiError(422, 'invalid', 'E-mail or phone, and a password (8 to 200), are required');
    const passwordHash = await hashPassword(password);
    const id = randomUUID();
    const found = await loginMustBeFree(() =>
      withShop(this.db, shopId, async (tx) => {
        await tx.insert(users).values({ id, shopId, role: 'cashier', login, passwordHash });
        return this.findUser(tx, eq(users.id, id));
      })
    );
    return found!.user;
  }

  /** The shop's accounts, oldest first. */
  team(shopId: string): Promise<SessionUser[]> {
    return withShop(this.db, shopId, async (tx) => {
      const rows = await tx
        .select({ id: users.id, role: users.role, shopId: users.shopId, shopName: shops.name, login: users.login })
        .from(users)
        .innerJoin(shops, eq(shops.id, users.shopId))
        .where(eq(users.shopId, shopId))
        .orderBy(users.createdAt);
      return rows as SessionUser[];
    });
  }

  async login(body: Record<string, unknown>, ip: string | null = null) {
    const login = typeof body?.login === 'string' && body.login.length <= 120 ? normalizeLogin(body.login) : null;
    // No password is longer than signup allows: refuse a longer one before hashing it
    const password = typeof body?.password === 'string' && body.password.length <= 200 ? body.password : null;
    const keys: [string, typeof LIMITS.login][] = [];
    if (login) keys.push([`login:${login}`, LIMITS.login]);
    if (ip) keys.push([`login-ip:${ip}`, LIMITS.loginIp]);
    await this.attempts.refuseIfBlocked(keys);
    // A login is looked up before any shop is known, so across shops; only this one row is read.
    const found = login && password ? await withPlatform(this.db, (tx) => this.findUser(tx, eq(users.login, login))) : undefined;
    const ok = password !== null && (await verifyPassword(password, found?.passwordHash ?? (await (dummyHash ??= hashPassword(randomUUID())))));
    if (!found || !ok) {
      await this.attempts.count(keys);
      throw new ApiError(401, 'bad_credentials', 'Wrong e-mail, phone or password');
    }
    await this.attempts.clear(`login:${login}`);
    return this.session(found.user);
  }

  /** A new access token and the next refresh token; 401 bad_refresh otherwise (see Sessions.rotate). */
  async refresh(body: Record<string, unknown>) {
    const token = typeof body?.refreshToken === 'string' && body.refreshToken.length <= 100 ? body.refreshToken : null;
    // The user is read and the access token signed inside the rotation: a failure there undoes it.
    const rotated = token
      ? await this.sessions.rotate(token, async (tx, userId) => {
          const found = await this.findUser(tx, eq(users.id, userId));
          if (!found) return null;
          const { user } = found;
          return { user, access: await issueAccess({ sub: user.id, role: user.role, shopId: user.shopId }) };
        })
      : null;
    if (!rotated) throw new ApiError(401, 'bad_refresh', 'Sign in again');
    return { ...rotated.loaded.access, refreshToken: rotated.refreshToken, user: rotated.loaded.user };
  }

  async logout(body: Record<string, unknown>): Promise<void> {
    if (typeof body?.refreshToken === 'string' && body.refreshToken.length <= 100) await this.sessions.revoke(body.refreshToken);
  }

  async me(auth: AuthContext): Promise<SessionUser> {
    const read = (tx: Tx) => this.findUser(tx, eq(users.id, auth.userId));
    const found = await (auth.shopId ? withShop(this.db, auth.shopId, read) : withPlatform(this.db, read));
    if (!found) throw new ApiError(401, 'unauthorized', 'This account no longer exists');
    return found.user;
  }

  private async findUser(tx: Tx, where: ReturnType<typeof eq>) {
    const [row] = await tx
      .select({ id: users.id, role: users.role, shopId: users.shopId, shopName: shops.name, login: users.login, passwordHash: users.passwordHash })
      .from(users)
      .leftJoin(shops, eq(shops.id, users.shopId))
      .where(where);
    if (!row) return undefined;
    const { passwordHash, ...user } = row;
    return { user: user as SessionUser, passwordHash };
  }

  private async session(user: SessionUser) {
    const access = await issueAccess({ sub: user.id, role: user.role, shopId: user.shopId });
    return { ...access, refreshToken: await this.sessions.issue(user.id), user };
  }
}
