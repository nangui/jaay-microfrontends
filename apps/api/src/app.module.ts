import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { TeamController } from './auth/team.controller.js';
import { AdminController } from './admin/admin.controller.js';
import { PagesController } from './admin/pages.controller.js';
import { CreditController } from './credit/credit.controller.js';
import { MODULE_EVENTS, NoModuleEvents } from './modules/module-events.js';
import { ModulesController } from './modules/modules.controller.js';
import { ModulesService } from './modules/modules.service.js';
import { DB, type Db } from './db/client.js';
import { HealthController } from './health/health.controller.js';
import { ApiErrorFilter } from './http/api-error.js';

@Module({})
export class AppModule {
  static forRoot(db: Db): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, AuthController, TeamController, ModulesController, CreditController, AdminController, PagesController],
      providers: [
        { provide: DB, useValue: db },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ApiErrorFilter },
        { provide: MODULE_EVENTS, useClass: NoModuleEvents },
        AuthService,
        ModulesService,
      ],
    };
  }
}
