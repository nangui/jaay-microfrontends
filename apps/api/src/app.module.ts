import { Module, type DynamicModule, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { Attempts } from './auth/attempts.js';
import { AuthService } from './auth/auth.service.js';
import { Sessions } from './auth/sessions.js';
import { TeamController } from './auth/team.controller.js';
import { AdminController } from './admin/admin.controller.js';
import { BillingController } from './billing/billing.controller.js';
import { ChargeCache } from './billing/charges.js';
import { POLAR, polarFromEnv } from './billing/polar.js';
import { WebhookController } from './billing/webhook.controller.js';
import { PagesController } from './admin/pages.controller.js';
import { CatalogController } from './catalog/catalog.controller.js';
import { CreditController } from './credit/credit.controller.js';
import { CreditService } from './credit/credit.service.js';
import { TillController } from './till/till.controller.js';
import { API_OPTIONS, type ApiOptions } from './api-options.js';
import { MODULE_EVENTS } from './modules/module-events.js';
import { StatsController } from './modules/stats.controller.js';
import { RealtimeService } from './realtime/realtime.service.js';
import { ModulesController } from './modules/modules.controller.js';
import { ModulesService } from './modules/modules.service.js';
import { DB, type Db } from './db/client.js';
import { HealthController } from './health/health.controller.js';
import { ApiErrorFilter } from './http/api-error.js';
import { ERROR_REPORTER, SentryReporter } from './observability/sentry.js';
import { TimingMiddleware } from './observability/timing.js';

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TimingMiddleware).forRoutes('*');
  }

  static forRoot(db: Db, options: ApiOptions = {}): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, AuthController, TeamController, ModulesController, StatsController, CatalogController, TillController, CreditController, AdminController, PagesController, BillingController, WebhookController],
      providers: [
        { provide: DB, useValue: db },
        { provide: API_OPTIONS, useValue: options },
        { provide: ERROR_REPORTER, useClass: SentryReporter },
        { provide: POLAR, useFactory: polarFromEnv },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ApiErrorFilter },
        RealtimeService,
        { provide: MODULE_EVENTS, useExisting: RealtimeService },
        Attempts,
        AuthService,
        Sessions,
        ModulesService,
        CreditService,
        ChargeCache,
      ],
    };
  }
}
