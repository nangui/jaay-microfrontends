// The /ws connection (ADR 0007), without React: the composition root (App.tsx) builds it once with
// the socket factory, the session store and a clock. Mirrors apps/web-shell/app/utils/realtime-client.ts.
import type { components } from '../api/schema';
import type { SessionStore } from '../session/session-store';

export type RealtimeMessage = components['schemas']['RealtimeMessage'];

/** What the client needs of a WebSocket (React Native's global `WebSocket` has it all). */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
}

export interface Clock {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

interface Deps {
  url: string;
  createSocket(url: string): SocketLike;
  /** The app's one session store: its renewal is the one the API client waits on too. */
  session: Pick<SessionStore, 'current' | 'renew' | 'signOut'>;
  clock: Clock;
  /** A message of an unknown version was ignored (reported to Sentry). */
  monitor: { ignoredMessage(version: unknown): void };
}

export interface RealtimeClient {
  start(): void;
  stop(): void;
  /** Back in the foreground: a reconnection that was waiting happens now. */
  resume(): void;
  subscribe(listener: (message: RealtimeMessage) => void): () => void;
}

const UNAUTHORIZED = 4401;
const NO_SHOP = 4403;
const EXPIRED = 4440;
const MAX_WAIT_S = 30;

/**
 * { type: 'auth', token } first, then the shop's full module state, now and on every change. After
 * a drop it reconnects, waiting 1, 2, 4… up to 30 s; the state then received is complete, so nothing
 * is missed. 4440: one renewal, shared with the HTTP requests, then it reconnects at once; a renewal
 * without an answer keeps the session and waits like a drop. 4401: the session is over.
 */
export function createRealtimeClient({ url, createSocket, session, clock, monitor }: Deps): RealtimeClient {
  const listeners = new Set<(message: RealtimeMessage) => void>();
  let socket: SocketLike | undefined;
  let timer: unknown;
  let attempt = 0;
  let stopped = true;

  function open() {
    timer = undefined;
    const token = session.current()?.token;
    if (stopped || !token) return;
    const current = createSocket(url);
    socket = current;
    current.onopen = () => current.send(JSON.stringify({ type: 'auth', token }));
    current.onmessage = ({ data }) => {
      if (socket !== current) return;
      let message: Partial<RealtimeMessage> | null;
      try {
        message = JSON.parse(String(data));
      } catch {
        return;
      }
      if (message?.v !== 1) return monitor.ignoredMessage(message?.v);
      if (message.type !== 'modules.changed') return;
      attempt = 0;
      listeners.forEach((listener) => listener(message as RealtimeMessage));
    };
    current.onclose = ({ code }) => {
      if (socket !== current) return;
      socket = undefined;
      if (stopped || code === NO_SHOP) return;
      if (code === UNAUTHORIZED) return void session.signOut();
      if (code === EXPIRED) return renewThenOpen(token);
      retryLater();
    };
  }

  function renewThenOpen(used: string) {
    // Renewed meanwhile by an HTTP request: only reconnect with the new token.
    const renewed = session.current()?.token !== used ? Promise.resolve(true) : session.renew();
    renewed.then((ok) => ok && open(), () => retryLater());
  }

  function retryLater() {
    if (stopped) return;
    const wait = Math.min(MAX_WAIT_S, 2 ** attempt);
    attempt++;
    timer = clock.setTimeout(open, wait * 1000);
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      attempt = 0;
      open();
    },
    stop() {
      stopped = true;
      clock.clearTimeout(timer);
      timer = undefined;
      const closing = socket;
      socket = undefined;
      closing?.close();
    },
    resume() {
      if (stopped || timer === undefined) return;
      clock.clearTimeout(timer);
      attempt = 0;
      open();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
