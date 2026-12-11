import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { Auth, Public, type AuthContext } from './roles.js';

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('auth/signup')
  signup(@Body() body: Record<string, unknown>) {
    return this.auth.signup(body);
  }

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  login(@Body() body: Record<string, unknown>) {
    return this.auth.login(body);
  }

  @Get('me')
  me(@Auth() auth: AuthContext) {
    return this.auth.me(auth);
  }
}
