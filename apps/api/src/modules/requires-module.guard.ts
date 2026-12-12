import { applyDecorators, Injectable, SetMetadata, UseGuards, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthContext } from '../auth/roles.js';
import { ApiError } from '../http/api-error.js';
import { ModulesService } from './modules.service.js';

const REQUIRED_MODULE = 'jaay:requires-module';

/** The API refuses a module's data while the module is inactive for the shop (ADR 0002). */
@Injectable()
export class RequiresModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly modules: ModulesService
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const key = this.reflector.getAllAndOverride<string>(REQUIRED_MODULE, [ctx.getHandler(), ctx.getClass()]);
    const auth: AuthContext = ctx.switchToHttp().getRequest().auth;
    if (!auth.shopId) throw new ApiError(403, 'forbidden', 'Only a shop account has modules');
    if (!(await this.modules.isActive(auth.shopId, key))) {
      throw new ApiError(403, 'module_inactive', `The ${key} module is not active for this shop`);
    }
    return true;
  }
}

export const RequiresModule = (key: string) => applyDecorators(SetMetadata(REQUIRED_MODULE, key), UseGuards(RequiresModuleGuard));
