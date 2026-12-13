import { inject, type InjectionKey } from 'vue';
import type { AuthService } from './auth';

/** Provided by the services plugin (app/plugins/services.ts); pages and layouts inject it. */
export const authServiceKey: InjectionKey<AuthService> = Symbol('AuthService');

function use<T>(key: InjectionKey<T>, name: string): T {
  const service = inject(key, null);
  if (!service) throw new Error(`use${name}(): no ${name} provided. Register app/plugins/services.ts, or provide its key.`);
  return service;
}

export const useAuthService = () => use(authServiceKey, 'AuthService');
