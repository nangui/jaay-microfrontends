// WebSocket push without a Nest gateway: on Vercel, only a `ws` server attached
// with `{ server }` receives upgrades (Nest's WsAdapter uses `noServer` and gets none).
import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { WebSocketServer } from 'ws';
import { INSTANCE } from './instance.js';

@Injectable()
export class RealtimeService implements OnApplicationBootstrap {
  private wss!: WebSocketServer;

  constructor(@Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost) {}

  onApplicationBootstrap() {
    this.wss = new WebSocketServer({ server: this.adapterHost.httpAdapter.getHttpServer(), path: '/ws' });
    this.wss.on('connection', (client) => {
      client.send(JSON.stringify({ event: 'hello', data: { instance: INSTANCE } }));
      // A push the client did not ask for, a moment after connecting.
      setTimeout(() => client.send(JSON.stringify({ event: 'module.activated', data: { module: 'credit', instance: INSTANCE } })), 1500);
    });
  }

  /** Sends to every client connected to this instance; returns how many. */
  broadcast(event: string, data: unknown): number {
    let sent = 0;
    for (const client of this.wss.clients) {
      if (client.readyState === 1) { client.send(JSON.stringify({ event, data })); sent++; }
    }
    return sent;
  }
}
