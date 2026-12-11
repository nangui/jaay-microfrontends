import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { AppModule } from './app.module.js';
import { createDb, createPool, type Db } from './db/client.js';

/**
 * The API on Nest's Node adapter; rawBody keeps the bytes the Polar webhook signature covers.
 * The database defaults to the app role's pool (DATABASE_URL_APP); tests pass their own.
 */
export async function createApp(db: Db = createDb(createPool())): Promise<NestNodeApplication> {
  return NestFactory.create<NestNodeApplication>(AppModule.forRoot(db), new NodeAdapter(), { rawBody: true, logger: ['error', 'warn'] });
}
