import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { Auth, Roles, Writes, type AuthContext } from './roles.js';

@Controller('shops/me/users')
@Roles('manager')
export class TeamController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  async list(@Auth() auth: AuthContext) {
    return { users: await this.auth.team(auth.shopId!) };
  }

  @Post()
  @Writes()
  createCashier(@Auth() auth: AuthContext, @Body() body: Record<string, unknown>) {
    return this.auth.createCashier(auth.shopId!, body);
  }
}
