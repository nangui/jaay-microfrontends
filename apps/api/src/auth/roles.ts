import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';

export type Role = 'super_admin' | 'demo' | 'manager' | 'cashier';

/** Who is calling, from the verified token. The shop always comes from here (ADR 0003). */
export interface AuthContext {
  userId: string;
  role: Role;
  shopId: string | null;
}

export const PUBLIC = 'jaay:public';
export const ROLES = 'jaay:roles';
export const WRITES = 'jaay:writes';

/** No token needed. Every other route requires one. */
export const Public = () => SetMetadata(PUBLIC, true);
/** Only these roles may call the route. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** The route changes data: the read-only demo account gets 403 read_only. */
export const Writes = () => SetMetadata(WRITES, true);

/** The caller's AuthContext, set by AuthGuard. */
export const Auth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => ctx.switchToHttp().getRequest().auth);
