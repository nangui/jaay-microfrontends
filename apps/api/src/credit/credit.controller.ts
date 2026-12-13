import { Controller, Get } from '@nestjs/common';
import { Roles } from '../auth/roles.js';
import { RequiresModule } from '../modules/requires-module.guard.js';

@Controller('credit')
@Roles('manager', 'cashier')
@RequiresModule('credit')
export class CreditController {
  // Customer accounts arrive with the mobile apps; this route proves the module gate.
  @Get('accounts')
  accounts() {
    return { accounts: [], totalFcfa: 0 };
  }
}
