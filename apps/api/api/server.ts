// Vercel entry: Vercel forwards WebSocket upgrades only to an exported node:http server
// (spike 2, ADR 0003). Nest is initialised without listen().
import { createApp } from '../src/app.factory.js';

const app = await createApp();
await app.init();

export default app.getHttpServer();
