import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { clientIp } from './attempts.js';
import { AuthService } from './auth.service.js';
import { Auth, Public, type AuthContext } from './roles.js';

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('auth/signup')
  signup(@Body() body: Record<string, unknown>, @Req() req: IncomingMessage) {
    return this.auth.signup(body, clientIp(req));
  }

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  login(@Body() body: Record<string, unknown>, @Req() req: IncomingMessage) {
    return this.auth.login(body, clientIp(req));
  }

  @Get('me')
  me(@Auth() auth: AuthContext) {
    return this.auth.me(auth);
  }
}
