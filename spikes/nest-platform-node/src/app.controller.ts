import { Controller, Get, Inject, MessageEvent, Post, Sse } from '@nestjs/common';
import { interval, map, take, type Observable } from 'rxjs';
import { RealtimeService } from './realtime.service.js';
import { INSTANCE } from './instance.js';

@Controller()
export class AppController {
  constructor(@Inject(RealtimeService) private readonly realtime: RealtimeService) {}

  @Get('health')
  health() {
    return { status: 'ok', instance: INSTANCE };
  }

  /** Simulates a module activation from another request. */
  @Post('activate')
  activate() {
    return { instance: INSTANCE, delivered: this.realtime.broadcast('module.activated', { module: 'credit', via: 'POST /activate' }) };
  }

  /** Fallback channel: Server-Sent Events. */
  @Sse('events')
  events(): Observable<MessageEvent> {
    return interval(1000).pipe(take(3), map((i) => ({ data: { tick: i, instance: INSTANCE } })));
  }
}
