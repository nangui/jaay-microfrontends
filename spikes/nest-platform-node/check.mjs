// Spike check: node check.mjs <base-url>
const base = process.argv[2] ?? 'http://localhost:3000';
const wsUrl = base.replace(/^http/, 'ws') + '/ws';

console.log('GET /health', await (await fetch(`${base}/health`)).json());

const received = [];
const ws = new WebSocket(wsUrl);
ws.addEventListener('message', (e) => received.push(JSON.parse(e.data)));
await new Promise((ok, ko) => { ws.addEventListener('open', ok); ws.addEventListener('error', () => ko(new Error('ws error'))); });
await new Promise((r) => setTimeout(r, 2500));
const activation = await (await fetch(`${base}/activate`, { method: 'POST' })).json();
await new Promise((r) => setTimeout(r, 1000));
ws.close();
console.log('WebSocket received', received);
console.log('POST /activate', activation);

const sse = await fetch(`${base}/events`);
console.log('GET /events', sse.status, sse.headers.get('content-type'));
console.log((await sse.text()).trim().split('\n\n'));
