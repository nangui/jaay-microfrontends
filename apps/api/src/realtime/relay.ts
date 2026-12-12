import pg from 'pg';

export const CHANNEL = 'jaay_events';

/**
 * One direct connection per instance, in LISTEN on jaay_events, open only while the instance has
 * WebSocket clients: Neon's compute can then suspend. LISTEN does not work through the pooler.
 */
export class Relay {
  private client?: pg.Client;
  private connecting?: Promise<void>;
  private wanted = false;

  /** The config, or a function giving it: read when the relay first connects, not at startup. */
  constructor(
    private readonly config: pg.ClientConfig | (() => pg.ClientConfig),
    private readonly onMessage: (payload: string) => void
  ) {}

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
    const client = this.client;
    this.client = undefined;
    await client?.end().catch(() => {});
  }

  private async connect(): Promise<void> {
    const client = new pg.Client(typeof this.config === 'function' ? this.config() : this.config);
    client.on('notification', (n) => n.channel === CHANNEL && n.payload && this.onMessage(n.payload));
    // A dropped connection (compute restart, network): reconnect while clients remain.
    client.on('error', () => {});
    client.on('end', () => {
      if (this.client !== client) return;
      this.client = undefined;
      if (this.wanted) setTimeout(() => this.wanted && void this.start().catch(() => {}), 1000).unref();
    });
    await client.connect();
    await client.query(`listen ${CHANNEL}`);
    if (!this.wanted) return void (await client.end());
    this.client = client;
  }
}
