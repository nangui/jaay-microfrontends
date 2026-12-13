import type pg from 'pg';
import { expect } from 'vitest';
import { TEST_DB } from './pg.js';

/** Resolves once `n` sessions of the test database wait on a lock; false if they never do. */
export async function waitingOn(owner: pg.Pool, n: number): Promise<boolean> {
  for (let i = 0; i < 300; i++) {
    const { rows } = await owner.query("select count(*)::int as n from pg_stat_activity where datname = $1 and wait_event_type = 'Lock'", [TEST_DB]);
    if (rows[0].n >= n) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return false;
}

/**
 * Requests sent at once still reach the database a few milliseconds apart. This holds a row
 * locked (`lock`: a `select ... for update`) until `waiting` of them wait on a lock inside their
 * transactions, then lets go. `requests` may itself wait (waitingOn) to start them in an order.
 */
export async function together<T>(owner: pg.Pool, lock: [sql: string, params: unknown[]], waiting: number, requests: () => Promise<T>[] | Promise<Promise<T>[]>): Promise<T[]> {
  const blocker = await owner.connect();
  try {
    await blocker.query('begin');
    await blocker.query(...lock);
    const all = Promise.resolve(requests()).then((started) => Promise.all(started));
    const met = await waitingOn(owner, waiting);
    await blocker.query('commit');
    expect(met, 'the requests never met inside the database').toBe(true);
    return await all;
  } finally {
    blocker.release();
  }
}
