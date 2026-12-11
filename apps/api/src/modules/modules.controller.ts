import { Body, Controller, Get, Put } from '@nestjs/common';
import { Auth, Roles, Writes, type AuthContext } from '../auth/roles.js';
import { ModulesService } from './modules.service.js';

@Controller('shops/me/modules')
export class ModulesController {
  constructor(private readonly modules: ModulesService) {}

  @Get()
  @Roles('manager', 'cashier')
  async list(@Auth() auth: AuthContext) {
    return { modules: await this.modules.list(auth.shopId!) };
  }

  @Put('order')
  @Roles('manager')
  @Writes()
  async reorder(@Auth() auth: AuthContext, @Body() body: { keys?: unknown }) {
    return { modules: await this.modules.reorder(auth.shopId!, body?.keys) };
  }
}
