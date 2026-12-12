import { ApiError } from '../http/api-error.js';

// Keyset pages, newest first, by (created_at, id). The cursor keeps created_at to the
// microsecond as Postgres stores it: a millisecond JavaScript Date would skip or repeat rows.

export interface Key {
  /** created_at in UTC, 'YYYY-MM-DDTHH:MI:SS.US' */
  at: string;
  id: string;
}

const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}$/;
const MAX_BIGINT = 9223372036854775807n;

/** The format is not enough: Postgres must be able to read the values (a real date, a bigint). */
function readable(at: string, id: string): boolean {
  const date = new Date(`${at.slice(0, 23)}Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 19) !== at.slice(0, 19)) return false;
  return !/^\d+$/.test(id) || BigInt(id) <= MAX_BIGINT;
}

export const encodeCursor = (key: Key) => Buffer.from(JSON.stringify([key.at, key.id])).toString('base64url');

export function decodeCursor(cursor: string | undefined, id: RegExp): Key | null {
  if (cursor === undefined) return null;
  try {
    const [at, value] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof at === 'string' && AT.test(at) && typeof value === 'string' && id.test(value) && readable(at, value)) return { at, id: value };
  } catch {
    // falls through to the 422
  }
  throw new ApiError(422, 'invalid', 'Unknown cursor');
}

export function parseLimit(raw: string | undefined): number {
  if (raw === undefined) return 100;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) throw new ApiError(422, 'invalid', 'limit must be 1 to 200');
  return limit;
}

/** Rows fetched with limit + 1: the extra row only says whether a next page exists. */
export function page<T extends { key: Key }>(rows: T[], limit: number) {
  const items = rows.slice(0, limit);
  return {
    items: items.map(({ key: _key, ...item }) => item),
    nextCursor: rows.length > limit ? encodeCursor(items[items.length - 1].key) : null,
  };
}
