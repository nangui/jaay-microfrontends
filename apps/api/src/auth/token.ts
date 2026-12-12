import { jwtVerify, SignJWT } from 'jose';
import type { Role } from './roles.js';

export interface TokenClaims {
  sub: string;
  role: Role;
  shopId: string | null;
}

const ROLES: readonly Role[] = ['super_admin', 'demo', 'manager', 'cashier'];

function secret(): Uint8Array {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) throw new Error('JWT_SECRET must be set, at least 32 characters');
  return new TextEncoder().encode(value);
}

export function signToken({ sub, role, shopId }: TokenClaims): Promise<string> {
  return new SignJWT({ role, shopId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secret());
}

/** Throws when the token is missing a claim, expired, or not signed with JWT_SECRET. exp in seconds. */
export async function verifyToken(token: string): Promise<TokenClaims & { exp?: number }> {
  const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
  const { sub, role, shopId } = payload as Partial<TokenClaims>;
  if (typeof sub !== 'string' || !ROLES.includes(role as Role) || (shopId !== null && typeof shopId !== 'string')) {
    throw new Error('token claims are malformed');
  }
  return { sub, role: role as Role, shopId: shopId ?? null, exp: payload.exp };
}
