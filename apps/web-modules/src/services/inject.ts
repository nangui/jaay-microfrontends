import { inject, type InjectionKey } from 'vue';
import type { BillingService } from './billing.js';
import type { ModulesService } from './modules.js';
import type { TeamService } from './team.js';

/** Provided by ModulesPage, the remote's root; its children inject them. */
export const modulesServiceKey: InjectionKey<ModulesService> = Symbol('ModulesService');
export const teamServiceKey: InjectionKey<TeamService> = Symbol('TeamService');
export const billingServiceKey: InjectionKey<BillingService> = Symbol('BillingService');

function use<T>(key: InjectionKey<T>, name: string): T {
  const service = inject(key, null);
  if (!service) throw new Error(`use${name}(): no ${name} provided. Render this view inside ModulesPage, or provide its key.`);
  return service;
}

export const useModulesService = () => use(modulesServiceKey, 'ModulesService');
export const useTeamService = () => use(teamServiceKey, 'TeamService');
export const useBillingService = () => use(billingServiceKey, 'BillingService');
