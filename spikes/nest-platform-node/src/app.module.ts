import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { RealtimeService } from './realtime.service.js';

@Module({ controllers: [AppController], providers: [RealtimeService] })
export class AppModule {}
