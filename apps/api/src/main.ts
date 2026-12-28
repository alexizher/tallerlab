import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { ENV, type Env } from './shared/infrastructure/config/env.js';

// rawBody: el webhook de WhatsApp verifica la firma sobre el cuerpo exacto.
// En producción cada línea es un JSON, para poder filtrarlas.
const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  rawBody: true,
  logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
});
configureApp(app);
await app.listen(app.get<Env>(ENV).PORT);
