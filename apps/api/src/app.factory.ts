import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { AppModule } from './app.module.js';
import type { ApiOptions } from './api-options.js';
import { createDb, createPool, type Db } from './db/client.js';

/**
 * The API on Nest's Node adapter; rawBody keeps the bytes the Polar webhook signature covers.
 * The database defaults to the app role's pool (DATABASE_URL_APP); tests pass their own.
 */
export async function createApp(db: Db = createDb(createPool()), options: ApiOptions = {}): Promise<NestNodeApplication> {
  const app = await NestFactory.create<NestNodeApplication>(AppModule.forRoot(db, options), new NodeAdapter(), {
    rawBody: true,
    logger: ['error', 'warn'],
  });
  // The web app is served from its own origin (WEB_URL); the token travels in a header, no cookies.
  app.enableCors({
    origin: process.env.WEB_URL ? [process.env.WEB_URL.replace(/\/$/, '')] : false,
    methods: ['GET', 'POST', 'PUT', 'PATCH'],
    allowedHeaders: ['authorization', 'content-type'],
    maxAge: 600,
  });
  return app;
}
