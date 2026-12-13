import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { RealtimeClient, type SocketLike } from '../app/utils/realtime-client.js';

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor(readonly url: string) { FakeSocket.all.push(this); }
  send(data: string) { this.sent.push(data); }
  close() { this.onclose?.({ code: 1000 }); }
  // test helpers
  open() { this.onopen?.(); }
  receive(msg: object) { this.onmessage?.({ data: JSON.stringify(msg) }); }
  drop(code = 1006) { this.onclose?.({ code }); }
}

const state = { v: 1, type: 'modules.changed', shopId: 's', modules: [], emittedAt: '2026-12-11T10:00:00Z' };
let client: RealtimeClient;
let token: string;
let renewResult: boolean | Error;
const renew = vi.fn(async () => {
  if (renewResult instanceof Error) throw renewResult;
  if (renewResult) token = 'tok-2';
  return renewResult;
});
const onUnauthorized = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  token = 'tok';
  renewResult = true;
  renew.mockClear();
  onUnauthorized.mockClear();
  client = new RealtimeClient({ url: 'ws://api.test/ws', getToken: () => token, renew, onUnauthorized, createSocket: (url) => new FakeSocket(url) });
});
afterEach(() => {
  client.stop();
  vi.useRealTimers();
});

test('the first message is auth with the token; the state received makes it connected', () => {
  client.start();
  const ws = FakeSocket.all[0];
  ws.open();
  expect(JSON.parse(ws.sent[0])).toEqual({ type: 'auth', token: 'tok', client: 'web' });
  expect(client.connected.value).toBe(false);
  ws.receive(state);
  expect(client.connected.value).toBe(true);
  expect(client.last.value).toEqual(state);
});

test('after a drop it reconnects, waiting 1 s, then 2 s, then 4 s, up to 30 s', () => {
  client.start();
  const waits: number[] = [];
  for (let i = 0; i < 7; i++) {
    FakeSocket.all.at(-1)!.drop();
    const before = FakeSocket.all.length;
    let waited = 0;
    while (FakeSocket.all.length === before) { vi.advanceTimersByTime(500); waited += 500; }
    waits.push(waited / 1000);
  }
  expect(waits).toEqual([1, 2, 4, 8, 16, 30, 30]);
  expect(client.connected.value).toBe(false);
});

test('a state received resets the wait to 1 s', () => {
  client.start();
  FakeSocket.all[0].drop();
  vi.advanceTimersByTime(1000);
  FakeSocket.all[1].drop();
  vi.advanceTimersByTime(2000);
  FakeSocket.all[2].open();
  FakeSocket.all[2].receive(state);
  FakeSocket.all[2].drop();
  vi.advanceTimersByTime(1000);
  expect(FakeSocket.all).toHaveLength(4);
});

test('a refused token (4401) stops reconnecting and ends the session', () => {
  client.start();
  FakeSocket.all[0].drop(4401);
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(1);
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

test('an expired token (4440) is renewed, then it reconnects at once with the new one', async () => {
  client.start();
  FakeSocket.all[0].drop(4440);
  await vi.advanceTimersByTimeAsync(0);
  expect(renew).toHaveBeenCalledOnce();
  expect(FakeSocket.all).toHaveLength(2);
  FakeSocket.all[1].open();
  expect(JSON.parse(FakeSocket.all[1].sent[0]).token).toBe('tok-2');
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('an expired token that cannot be renewed ends the session, without reconnecting', async () => {
  renewResult = false;
  client.start();
  FakeSocket.all[0].drop(4440);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(FakeSocket.all).toHaveLength(1);
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

test('an expired token whose renewal could not reach the API keeps the session and retries after the usual wait', async () => {
  renewResult = new Error('API unreachable');
  client.start();
  FakeSocket.all[0].drop(4440);
  await vi.advanceTimersByTimeAsync(0);
  expect(FakeSocket.all).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1000);
  expect(FakeSocket.all).toHaveLength(2);
  expect(onUnauthorized).not.toHaveBeenCalled();
});

test('stop closes the socket and does not reconnect', () => {
  client.start();
  client.stop();
  vi.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(1);
});

test('a frame that is not a JSON message is ignored, the connection goes on', () => {
  client.start();
  const ws = FakeSocket.all[0];
  ws.open();
  for (const data of ['not json', 'null', '42']) expect(() => ws.onmessage!({ data })).not.toThrow();
  expect(client.last.value).toBeNull();
  ws.receive(state);
  expect(client.last.value).toEqual(state);
});
