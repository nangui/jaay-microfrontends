// The shop's team. No Vue here: views get this through useTeamService().
import { call, type Result } from '@jaay/web-kit/result.js';
import type { Api, User } from '../types.js';

export interface TeamService {
  list(): Promise<Result<User[]>>;
  addCashier(account: { login: string; password: string }): Promise<Result<User>>;
}

export function createTeamService(api: Api): TeamService {
  return {
    list: () => call(() => api.GET('/shops/me/users'), (d) => d.users),
    addCashier: (account) => call(() => api.POST('/shops/me/users', { body: account })),
  };
}
