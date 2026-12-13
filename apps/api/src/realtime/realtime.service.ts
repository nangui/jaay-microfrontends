import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { HttpAdapterHost, ModuleRef } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { WebSocket, WebSocketServer } from 'ws';
import { isExpired, verifyToken } from '../auth/token.js';
import { API_OPTIONS, type ApiOptions } from '../api-options.js';
import { databaseUrl, DB, type Db } from '../db/client.js';
import type { Tx } from '../db/tenant.js';
import type { ModuleEvents, RealtimeMessage } from '../modules/module-events.js';
import { ModulesService } from '../modules/modules.service.js';
import { Presence } from './presence.js';
import { CHANNEL, Relay } from './relay.js';

const UNAUTHORIZED = 4401;
const NO_SHOP = 4403;
/** The token has expired: the client renews it and reconnects, no new sign-in. */
const EXPIRED = 4440;
/** Only the auth message comes from clients; a token is well under this. */
const MAX_FRAME_BYTES = 16 * 1024;

/**
 * `ws` on Nest's HTTP server (ADR 0003). A client sends { type: 'auth', token } first; it then
 * receives its shop's full module state, now and after every change. Changes reach every
 * instance through Postgres NOTIFY (ADR 0007).
 */
@Injectable()
export class RealtimeService implements ModuleEvents, OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Realtime');
  private readonly instanceId = randomUUID();
  private readonly shops = new Map<string, Set<WebSocket>>();
  /** Messages delivered per shop, so a resync never sends a state older than one delivered. */
  private readonly delivered = new Map<string, number>();
  private readonly relay: Relay;
  private readonly web = new WeakSet<WebSocket>();
  private readonly presence: Presence;
  private wss?: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly moduleRef: ModuleRef,
    @Inject(DB) private readonly db: Db,
    @Inject(API_OPTIONS) private readonly options: ApiOptions
  ) {
    const relayConfig = options.relay ?? (() => ({ connectionString: databaseUrl('DATABASE_URL_APP_UNPOOLED') }));
    this.relay = new Relay(relayConfig, (payload) => this.deliver(payload));
    this.relay.on('resynced', () => void this.resync());
    this.presence = new Presence(db, this.instanceId);
  }

  get listening(): boolean {
    return this.relay.listening;
  }

  /** Sent with the change's transaction: Postgres delivers it only if the change commits. */
  async publish(msg: RealtimeMessage, tx?: Tx): Promise<void> {
    await (tx ?? this.db).execute(sql`select pg_notify(${CHANNEL}, ${JSON.stringify(msg)})`);
  }

  onApplicationBootstrap(): void {
    this.wss = new WebSocketServer({ server: this.adapterHost.httpAdapter.getHttpServer(), path: '/ws', maxPayload: MAX_FRAME_BYTES });
    this.wss.on('connection', (ws) => this.accept(ws));
    this.heartbeat = setInterval(() => void this.savePresence(), 30_000).unref();
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.heartbeat);
    for (const ws of this.wss?.clients ?? []) ws.terminate();
    this.wss?.close();
    this.shops.clear();
    await this.relay.stop();
    await this.presence.save(new Map()).catch(() => {});
  }

  private accept(ws: WebSocket): void {
    ws.on('error', () => {});
    const timer = setTimeout(() => ws.close(UNAUTHORIZED, 'auth timeout'), this.options.authTimeoutMs ?? 5000);
    ws.once('message', async (data) => {
      clearTimeout(timer);
      let shopId: string | null;
      let exp: number;
      try {
        const msg = JSON.parse(String(data));
        if (msg?.type !== 'auth' || typeof msg.token !== 'string') throw new Error('not an auth message');
        // The web shop space says so; it is not a phone and must not count as one.
        if (msg.client === 'web') this.web.add(ws);
        ({ shopId, exp } = await verifyToken(msg.token));
      } catch (err) {
        return isExpired(err) ? ws.close(EXPIRED, 'token expired') : ws.close(UNAUTHORIZED, 'unauthorized');
      }
      if (!shopId) return ws.close(NO_SHOP, 'only shop accounts receive module changes');
      if (ws.readyState !== WebSocket.OPEN) return;
      // The token's rights end with it: the client renews it and reconnects.
      const expiry = setTimeout(() => ws.close(EXPIRED, 'token expired'), Math.max(0, exp * 1000 - Date.now()));
      ws.once('close', () => clearTimeout(expiry));
      try {
        await this.join(shopId, ws);
      } catch (err) {
        this.logger.error(err);
        ws.close(1011, 'internal error');
      }
    });
  }

  private async join(shopId: string, ws: WebSocket): Promise<void> {
    const clients = this.shops.get(shopId) ?? new Set<WebSocket>();
    this.shops.set(shopId, clients.add(ws));
    ws.on('close', () => void this.leave(shopId, ws));
    await this.relay.start();
    await this.savePresence();
    const modules = await this.moduleRef.get(ModulesService, { strict: false }).list(shopId);
    this.send(ws, { v: 1, type: 'modules.changed', shopId, modules, emittedAt: new Date().toISOString() });
  }

  private async leave(shopId: string, ws: WebSocket): Promise<void> {
    const clients = this.shops.get(shopId);
    clients?.delete(ws);
    if (clients?.size === 0) {
      this.shops.delete(shopId);
      this.delivered.delete(shopId);
    }
    if (this.shops.size === 0) await this.relay.stop();
    await this.savePresence();
  }

  private deliver(payload: string): void {
    const msg = JSON.parse(payload) as RealtimeMessage;
    this.delivered.set(msg.shopId, (this.delivered.get(msg.shopId) ?? 0) + 1);
    for (const ws of this.shops.get(msg.shopId) ?? []) this.send(ws, msg);
  }

  /** After LISTEN reconnects: changes made while it was down were not relayed, so resend each shop's state. */
  private async resync(): Promise<void> {
    const service = this.moduleRef.get(ModulesService, { strict: false });
    for (const shopId of [...this.shops.keys()]) {
      const seen = this.delivered.get(shopId);
      try {
        const modules = await service.list(shopId);
        if (this.delivered.get(shopId) !== seen) continue;
        const msg: RealtimeMessage = { v: 1, type: 'modules.changed', shopId, modules, emittedAt: new Date().toISOString() };
        for (const ws of this.shops.get(shopId) ?? []) this.send(ws, msg);
      } catch (err) {
        this.logger.warn(`shop ${shopId} not resynced: ${err}`);
      }
    }
  }

  private send(ws: WebSocket, msg: RealtimeMessage): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  private savePresence(): Promise<void> {
    const counts = new Map([...this.shops].map(([shopId, clients]) => [shopId, [...clients].filter((ws) => !this.web.has(ws)).length]));
    return this.presence.save(counts).catch((err) => this.logger.warn(`presence not saved: ${err}`));
  }
}
