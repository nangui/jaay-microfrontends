import { inject, type InjectionKey } from 'vue';
import type { AdminService } from './admin.js';

/** Provided by AdminPage, the remote's root; its children inject it. */
export const adminServiceKey: InjectionKey<AdminService> = Symbol('AdminService');

export function useAdminService(): AdminService {
  const service = inject(adminServiceKey, null);
  if (!service) throw new Error('useAdminService(): no AdminService provided. Render this view inside AdminPage, or provide adminServiceKey.');
  return service;
}
