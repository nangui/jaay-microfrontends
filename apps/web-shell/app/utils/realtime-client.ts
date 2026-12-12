import { ref, shallowRef } from 'vue';
import type { components } from '@jaay/contract/schema';

export type RealtimeMessage = components['schemas']['RealtimeMessage'];

export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
}

export interface RealtimeOptions {
  url: string;
  getToken: () => string | null;
  createSocket?: (url: string) => SocketLike;
}

/** Codes the API closes with when the token is refused or has no shop: retrying cannot help. */
const FINAL = new Set([4401, 4403]);
const MAX_WAIT_S = 30;

/**
 * The /ws connection: { type: 'auth', token } first, then the shop's full module state on every
 * change. After a drop it reconnects, waiting 1, 2, 4… up to 30 s; the state it then receives is
 * complete, so nothing is missed.
 */
export class RealtimeClient {
  readonly connected = ref(false);
  readonly last = shallowRef<RealtimeMessage | null>(null);
  private socket?: SocketLike;
  private timer?: ReturnType<typeof setTimeout>;
  private attempt = 0;
  private stopped = true;

  constructor(private readonly options: RealtimeOptions) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.open();
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.socket?.close();
    this.socket = undefined;
    this.connected.value = false;
  }

  private open(): void {
    const token = this.options.getToken();
    if (!token) return;
    const create = this.options.createSocket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
    const socket = create(this.options.url);
    this.socket = socket;
    // client: 'web' keeps this tab out of the shop's « connected phones ».
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token, client: 'web' }));
    socket.onmessage = (event) => {
      let msg: RealtimeMessage | null;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return; // not JSON: ignored, the connection goes on
      }
      if (msg?.type !== 'modules.changed') return;
      this.last.value = msg;
      this.connected.value = true;
      this.attempt = 0;
    };
    socket.onclose = ({ code }) => {
      if (this.socket !== socket) return;
      this.connected.value = false;
      if (this.stopped || FINAL.has(code)) return;
      const wait = Math.min(MAX_WAIT_S, 2 ** this.attempt);
      this.attempt++;
      this.timer = setTimeout(() => !this.stopped && this.open(), wait * 1000);
    };
  }
}
