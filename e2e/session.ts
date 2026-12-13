import type { APIRequestContext, BrowserContext } from '@playwright/test';

export interface Session { token: string; refreshToken: string; expiresAt: string; user: { id: string; shopId: string | null; shopName: string | null; login: string } }

export async function signup(request: APIRequestContext, shopName: string): Promise<Session> {
  const res = await request.post('http://localhost:3000/auth/signup', {
    data: { shopName, login: `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@jaay.example`, password: 'pikine-2026' },
  });
  if (!res.ok()) throw new Error(`signup ${res.status()}`);
  return res.json();
}

export async function login(request: APIRequestContext, login: string, password: string): Promise<Session> {
  const res = await request.post('http://localhost:3000/auth/login', { data: { login, password } });
  if (!res.ok()) throw new Error(`login ${res.status()}`);
  return res.json();
}

/** Opens a browser context already signed in, as the web host keeps the session in localStorage. */
export async function signedIn(context: BrowserContext, session: Session): Promise<void> {
  await context.addInitScript((value) => localStorage.setItem('jaay.session', value), JSON.stringify(session));
}
