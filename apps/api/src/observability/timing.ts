import { Injectable, type NestMiddleware } from '@nestjs/common';
import { performance } from 'node:perf_hooks';

interface Res {
  writeHead: (...args: unknown[]) => unknown;
  setHeader(name: string, value: string): void;
  headersSent: boolean;
}

/** Server-Timing: app;dur=<ms> on every response, set just before the headers leave. */
@Injectable()
export class TimingMiddleware implements NestMiddleware {
  use(_req: unknown, res: Res, next: () => void): void {
    const start = performance.now();
    const writeHead = res.writeHead;
    res.writeHead = function (this: Res, ...args: unknown[]) {
      if (!this.headersSent) this.setHeader('Server-Timing', `app;dur=${(performance.now() - start).toFixed(1)}`);
      return writeHead.apply(this, args);
    };
    next();
  }
}
