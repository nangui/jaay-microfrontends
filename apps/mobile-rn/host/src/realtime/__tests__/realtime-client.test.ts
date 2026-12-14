import { createRealtimeClient, systemClock, type RealtimeClient, type SocketLike } from '../realtime-client';
import { session as signedIn } from '../../testing/fixtures';
import realtimeJson from '../../../../../../packages/contract/fixtures/RealtimeMessage.json';

/** A socket faked by hand: the test opens it, sends it messages and drops it with a close code. */
class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  constructor(readonly url: string) { FakeSocket.all.push(this); }
  send(data: string) { this.sent.push(data); }
  close() { this.closed = true; this.onclose?.({ code: 1000 }); }
  open() { this.onopen?.(); }
  receive(msg: unknown) { this.onmessage?.({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) }); }
  drop(code = 1006) { this.onclose?.({ code }); }
}
const last = () => FakeSocket.all[FakeSocket.all.length - 1]!;

function fakeSession() {
  let current: typeof signedIn | null = { ...signedIn, token: 'tok-1' };
  return {
    current: jest.fn(() => current),
    renew: jest.fn(async (): Promise<boolean> => {
      current = { ...current!, token: 'tok-2' };
      return true;
    }),
    signOut: jest.fn(async () => { current = null; }),
    set(token: string | null) { current = token ? { ...signedIn, token } : null; },
  };
}

let session: ReturnType<typeof fakeSession>;
let monitor: { ignoredMessage: jest.Mock };
let client: RealtimeClient;

beforeEach(() => {
  jest.useFakeTimers();
  FakeSocket.all = [];
  session = fakeSession();
  monitor = { ignoredMessage: jest.fn() };
  client = createRealtimeClient({ url: 'ws://api.test/ws', createSocket: (url) => new FakeSocket(url), session, clock: systemClock, monitor });
});
afterEach(() => {
  client.stop();
  jest.useRealTimers();
});

/** Lets the renewal's promise settle. */
const settle = () => jest.advanceTimersByTimeAsync(0);

test('signs in with the access token first, as a phone, then hands each module state to its listeners', () => {
  const heard = jest.fn();
  client.subscribe(heard);
  client.start();
  expect(last().url).toBe('ws://api.test/ws');
  last().open();
  expect(JSON.parse(last().sent[0]!)).toEqual({ type: 'auth', token: 'tok-1' });
  last().receive(realtimeJson);
  expect(heard).toHaveBeenCalledWith(realtimeJson);
});

test('a message of another version (v: 2) is ignored and reported; so is one that is not JSON or not a module state', () => {
  const heard = jest.fn();
  client.subscribe(heard);
  client.start();
  last().open();
  last().receive({ ...realtimeJson, v: 2 });
  last().receive('not json');
  last().receive({ v: 1, type: 'sales.changed' });
  expect(heard).not.toHaveBeenCalled();
  expect(monitor.ignoredMessage).toHaveBeenCalledWith(2);
  last().receive(realtimeJson);
  expect(heard).toHaveBeenCalledTimes(1);
});

test('after a drop it reconnects, waiting 1 s, 2 s, 4 s… up to 30 s', () => {
  client.start();
  const waits: number[] = [];
  for (let i = 0; i < 7; i++) {
    last().drop();
    const before = FakeSocket.all.length;
    let waited = 0;
    while (FakeSocket.all.length === before) {
      jest.advanceTimersByTime(500);
      waited += 500;
    }
    waits.push(waited);
  }
  expect(waits).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
});

test('a module state received resets the wait to 1 s', () => {
  client.start();
  last().drop();
  jest.advanceTimersByTime(1000);
  last().drop();
  jest.advanceTimersByTime(2000);
  last().open();
  last().receive(realtimeJson);
  const count = FakeSocket.all.length;
  last().drop();
  jest.advanceTimersByTime(999);
  expect(FakeSocket.all).toHaveLength(count);
  jest.advanceTimersByTime(1);
  expect(FakeSocket.all).toHaveLength(count + 1);
});

test('4440 (token expired): one renewal, then it reconnects at once with the new token; no sign-in screen', async () => {
  client.start();
  last().open();
  last().drop(4440);
  await settle();
  expect(session.renew).toHaveBeenCalledTimes(1);
  expect(session.signOut).not.toHaveBeenCalled();
  expect(FakeSocket.all).toHaveLength(2);
  last().open();
  expect(JSON.parse(last().sent[0]!)).toEqual({ type: 'auth', token: 'tok-2' });
});

test('4440 after the HTTP client renewed meanwhile: no second renewal, it only reconnects', async () => {
  client.start();
  last().open();
  session.set('tok-renewed-by-http');
  last().drop(4440);
  await settle();
  expect(session.renew).not.toHaveBeenCalled();
  last().open();
  expect(JSON.parse(last().sent[0]!)).toEqual({ type: 'auth', token: 'tok-renewed-by-http' });
});

test('a renewal without an answer (network, 500) keeps the session and tries again after a wait', async () => {
  session.renew.mockRejectedValueOnce(new Error('session renewal failed: internal'));
  client.start();
  last().drop(4440);
  await settle();
  expect(session.signOut).not.toHaveBeenCalled();
  expect(FakeSocket.all).toHaveLength(1);
  await jest.advanceTimersByTimeAsync(1000);
  expect(FakeSocket.all).toHaveLength(2);
});

test('a refused renewal (the store signed out) does not reconnect', async () => {
  session.renew.mockImplementationOnce(async () => { session.set(null); return false; });
  client.start();
  last().drop(4440);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(FakeSocket.all).toHaveLength(1);
});

test('4401 (unauthorized): the session is over, back to sign-in, no reconnection', async () => {
  client.start();
  last().drop(4401);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(session.signOut).toHaveBeenCalledTimes(1);
  expect(FakeSocket.all).toHaveLength(1);
});

test('back in the foreground while waiting to reconnect: reconnects at once', () => {
  client.start();
  last().drop();
  jest.advanceTimersByTime(1000);
  last().drop();
  client.resume();
  expect(FakeSocket.all).toHaveLength(3);
  // The wait it cancelled does not open a second socket.
  jest.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(3);
});

test('back in the foreground with a live connection: keeps it', () => {
  client.start();
  last().open();
  last().receive(realtimeJson);
  client.resume();
  expect(FakeSocket.all).toHaveLength(1);
});

test('stop (sign-out, shop closed) closes the socket and never reconnects', () => {
  const heard = jest.fn();
  client.subscribe(heard);
  client.start();
  const socket = last();
  client.stop();
  expect(socket.closed).toBe(true);
  socket.receive(realtimeJson);
  jest.advanceTimersByTime(60_000);
  expect(FakeSocket.all).toHaveLength(1);
  expect(heard).not.toHaveBeenCalled();
});

test('no session, no connection', () => {
  session.set(null);
  client.start();
  expect(FakeSocket.all).toHaveLength(0);
});
