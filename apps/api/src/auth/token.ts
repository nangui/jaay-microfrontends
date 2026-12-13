import { errors, jwtVerify, SignJWT } from 'jose';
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

/** Access tokens are short-lived; the client renews them with its refresh token (auth/sessions.ts). */
export const ACCESS_TTL_S = 15 * 60;

/** Signs an access token and says when it expires. */
export async function issueAccess({ sub, role, shopId }: TokenClaims): Promise<{ token: string; expiresAt: string }> {
  const iat = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({ role, shopId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuedAt(iat)
    .setExpirationTime(iat + ACCESS_TTL_S)
    .sign(secret());
  return { token, expiresAt: new Date((iat + ACCESS_TTL_S) * 1000).toISOString() };
}

export async function signToken(claims: TokenClaims): Promise<string> {
  return (await issueAccess(claims)).token;
}

/** True when verifyToken refused a well-signed token only because it has expired. */
export const isExpired = (err: unknown): boolean => err instanceof errors.JWTExpired;

/** Throws when the token is missing a claim (exp included), expired, or not signed with JWT_SECRET. exp in seconds. */
export async function verifyToken(token: string): Promise<TokenClaims & { exp: number }> {
  // A token without exp would never expire: refused, whoever signed it.
  const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'], requiredClaims: ['exp'] });
  const { sub, role, shopId } = payload as Partial<TokenClaims>;
  if (typeof sub !== 'string' || !ROLES.includes(role as Role) || (shopId !== null && typeof shopId !== 'string')) {
    throw new Error('token claims are malformed');
  }
  return { sub, role: role as Role, shopId: shopId ?? null, exp: payload.exp! };
}
