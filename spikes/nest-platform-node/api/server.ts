// Vercel entry: Vercel forwards WebSocket upgrades only to an exported node:http server
// (docs: /docs/functions/websockets). Nest is initialised without listen();
// RealtimeService attaches the WebSocket server during init.
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { AppModule } from '../src/app.module.js';

const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());
app.enableCors();
await app.init();

export default app.getHttpServer();
