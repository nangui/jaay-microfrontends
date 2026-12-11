// Local start. On Vercel, api/server.ts is the entry.
import { createApp } from './app.factory.js';

const app = await createApp();
await app.listen(Number(process.env.PORT ?? 3000));
