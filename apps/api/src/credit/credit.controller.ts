import { Body, Controller, Get, Headers, Param, Post, Res } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Auth, Roles, Writes, type AuthContext } from '../auth/roles.js';
import { isUuid } from '../db/tenant.js';
import { ApiError } from '../http/api-error.js';
import { RequiresModule } from '../modules/requires-module.guard.js';
import { CreditService } from './credit.service.js';

const MAX_AMOUNT = 1_000_000_000;
const invalid = (message: string) => new ApiError(422, 'invalid', message);
const customerId = (id: string) => {
  if (!isUuid(id)) throw new ApiError(404, 'not_found', 'No such customer');
  return id.toLowerCase();
};

/**
 * The till's cashier works the ledger too: adds a customer, takes a repayment. Each route needs
 * the credit module; a repayment checks it inside its transaction, after a retry is answered.
 */
@Controller('credit')
@Roles('manager', 'cashier')
export class CreditController {
  constructor(
    private readonly credit: CreditService,
    private readonly adapterHost: HttpAdapterHost
  ) {}

  @Get('accounts')
  @RequiresModule('credit')
  accounts(@Auth() auth: AuthContext) {
    return this.credit.accounts(auth.shopId!);
  }

  @Post('customers')
  @Writes()
  @RequiresModule('credit')
  createCustomer(@Auth() auth: AuthContext, @Body() body: Record<string, unknown>) {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (name.length < 1 || name.length > 80) throw invalid('A name is 1 to 80 characters');
    const raw = body.phone ?? null;
    if (raw !== null && typeof raw !== 'string') throw invalid('A phone is text');
    const phone = raw?.trim() || null;
    if (phone && phone.length > 30) throw invalid('A phone is at most 30 characters');
    return this.credit.createCustomer(auth.shopId!, name, phone);
  }

  @Get('customers/:id/entries')
  @RequiresModule('credit')
  entries(@Auth() auth: AuthContext, @Param('id') id: string) {
    return this.credit.entries(auth.shopId!, customerId(id));
  }

  /**
   * 201 for a new repayment, 200 for one already recorded with this key, even with credit off
   * since (as a sale on credit): no route guard, CreditService.repay checks the module itself.
   */
  @Post('customers/:id/repayments')
  @Writes()
  async repay(@Auth() auth: AuthContext, @Param('id') id: string, @Headers('idempotency-key') key: unknown, @Body() body: Record<string, unknown>, @Res() res: unknown) {
    const customer = customerId(id);
    if (typeof key !== 'string' || !isUuid(key)) throw invalid('An Idempotency-Key header holding a UUID is required');
    const amount = body?.amountFcfa;
    if (!Number.isInteger(amount) || (amount as number) < 1 || (amount as number) > MAX_AMOUNT) {
      throw invalid(`amountFcfa is a whole number from 1 to ${MAX_AMOUNT}`);
    }
    const { entry, created } = await this.credit.repay(auth.shopId!, auth.userId, customer, key, amount as number);
    this.adapterHost.httpAdapter.reply(res, entry, created ? 201 : 200);
  }
}
