import { EventEmitter } from 'node:events';
import pg from 'pg';

export const CHANNEL = 'jaay_events';
/** Names the LISTEN connection in pg_stat_activity. */
export const RELAY_APPLICATION = 'jaay-relay';

/**
 * One direct connection per instance, in LISTEN on jaay_events, open only while the instance has
 * WebSocket clients: Neon's compute can then suspend. LISTEN does not work through the pooler.
 * Emits `resynced` once LISTEN is back after a dropped connection: messages sent meanwhile are lost.
 */
export class Relay extends EventEmitter<{ resynced: [] }> {
  private client?: pg.Client;
  private connecting?: Promise<void>;
  private wanted = false;
  private dropped = false;

  /** The config, or a function giving it: read when the relay first connects, not at startup. */
  constructor(
    private readonly config: pg.ClientConfig | (() => pg.ClientConfig),
    private readonly onMessage: (payload: string) => void
  ) {
    super();
  }

  get listening(): boolean {
    return this.client !== undefined;
  }

  /** Resolves once LISTEN is active, so a change committed afterwards is not missed. */
  start(): Promise<void> {
    this.wanted = true;
    if (this.client) return Promise.resolve();
    return (this.connecting ??= this.connect().finally(() => (this.connecting = undefined)));
  }

  async stop(): Promise<void> {
    this.wanted = false;
    await this.connecting?.catch(() => {});
    // A start() while this stop() waited wants the connection: keep it.
    if (this.wanted) return;
    this.dropped = false;
    const client = this.client;
    this.client = undefined;
    await client?.end().catch(() => {});
  }

  private async connect(): Promise<void> {
    const config = typeof this.config === 'function' ? this.config() : this.config;
    const client = new pg.Client({ ...config, application_name: RELAY_APPLICATION });
    client.on('notification', (n) => n.channel === CHANNEL && n.payload && this.onMessage(n.payload));
    // A dropped connection (compute restart, network): reconnect while clients remain.
    client.on('error', () => {});
    client.on('end', () => {
      if (this.client !== client) return;
      this.client = undefined;
      this.dropped = true;
      if (this.wanted) this.reconnect();
    });
    await client.connect();
    await client.query(`listen ${CHANNEL}`);
    if (!this.wanted) return void (await client.end());
    this.client = client;
    if (this.dropped) {
      this.dropped = false;
      this.emit('resynced');
    }
  }

  /** Every second until LISTEN is back, while clients remain. */
  private reconnect(): void {
    setTimeout(() => this.wanted && void this.start().catch(() => this.reconnect()), 1000).unref();
  }
}
