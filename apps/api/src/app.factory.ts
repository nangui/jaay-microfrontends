import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { AppModule } from './app.module.js';

/** The API on Nest's Node adapter; rawBody keeps the bytes the Polar webhook signature covers. */
export async function createApp(): Promise<NestNodeApplication> {
  return NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter(), { rawBody: true, logger: ['error', 'warn'] });
}
