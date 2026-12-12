import type pg from 'pg';

/** Settings tests change; production uses the defaults. */
export interface ApiOptions {
  /** LISTEN connection; default DATABASE_URL_APP_UNPOOLED. */
  relay?: pg.ClientConfig;
  /** Time a WebSocket client has to send its auth message; default 5000. */
  authTimeoutMs?: number;
}

export const API_OPTIONS = Symbol('API_OPTIONS');
