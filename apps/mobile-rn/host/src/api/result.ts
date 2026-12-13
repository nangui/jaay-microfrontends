// What services give the screens instead of a raw HTTP answer (ADR 0011). No React here.
// Same shape as the web's @jaay/web-kit/result.ts; this app lives outside the workspace.
import type { components } from './schema';

/** A code from the contract, or `network` when no answer came. */
export type ServiceError = components['schemas']['Error']['error']['code'] | 'network';
export type Result<T> = { ok: true; data: T } | { ok: false; error: ServiceError };

interface Answer<T> { data?: T; error?: unknown }

/** Runs one openapi-fetch request; `pick` keeps the part of the body the screen needs. */
export async function call<T, U = T>(request: () => Promise<Answer<T>>, pick: (data: T) => U = (d) => d as unknown as U): Promise<Result<U>> {
  let answer: Answer<T>;
  try {
    answer = await request();
  } catch {
    return { ok: false, error: 'network' };
  }
  if (answer.data !== undefined) return { ok: true, data: pick(answer.data) };
  const code = (answer.error as { error?: { code?: ServiceError } } | undefined)?.error?.code;
  return { ok: false, error: code ?? 'internal' };
}
