import type pg from 'pg';

/** Settings tests change; production uses the defaults. */
export interface ApiOptions {
  /** LISTEN connection; default DATABASE_URL_APP_UNPOOLED. */
  relay?: pg.ClientConfig;
  /** Time a WebSocket client has to send its auth message; default 5000. */
  authTimeoutMs?: number;
  /** Polar prices (ChargeCache); default 10 min in cache, 1500 ms for Polar to answer. */
  charges?: { ttlMs?: number; timeoutMs?: number };
}

export const API_OPTIONS = Symbol('API_OPTIONS');
