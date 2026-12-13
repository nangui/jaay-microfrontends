import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiError } from '../http/api-error.js';
import { PUBLIC, ROLES, WRITES, type AuthContext, type Role } from './roles.js';
import { isExpired, verifyToken } from './token.js';

/** Global: every route needs a valid bearer token unless marked @Public(). Sets req.auth. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const [scheme, token] = String(req.headers?.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'unauthorized', 'Sign in first');
    const claims = await verifyToken(token).catch((err) => {
      // The client renews an expired token with its refresh token; any other one means sign in again.
      if (isExpired(err)) throw new ApiError(401, 'token_expired', 'Access token expired, renew it');
      throw new ApiError(401, 'unauthorized', 'Session invalid');
    });
    const auth: AuthContext = { userId: claims.sub, role: claims.role, shopId: claims.shopId };
    req.auth = auth;

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(auth.role)) throw new ApiError(403, 'forbidden', 'Not allowed for this role');
    // Any method that can change data is refused to demo, @Writes or not: a forgotten tag fails closed.
    const writes = !['GET', 'HEAD', 'OPTIONS'].includes(String(req.method).toUpperCase());
    if (auth.role === 'demo' && (writes || this.reflector.getAllAndOverride<boolean>(WRITES, targets))) {
      throw new ApiError(403, 'read_only', 'The demo account is read-only');
    }
    return true;
  }
}
