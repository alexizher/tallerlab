import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ENV, type Env } from './shared/infrastructure/config/env.js';
import { ipClienteDelProxy } from './shared/infrastructure/http/ip-cliente.js';
import { registrarPeticion } from './shared/infrastructure/http/registro-peticiones.js';

/** Middleware común a main.ts y a las pruebas de integración. */
export function configureApp(app: NestExpressApplication): void {
  const env = app.get<Env>(ENV);
  // Hay un proxy delante: la IP real viene en X-Forwarded-For.
  app.set('trust proxy', 1);
  app.use(ipClienteDelProxy(env.PROXY_SECRETO));
  app.use(registrarPeticion);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: env.CORS_ORIGIN, credentials: true });
  app.enableShutdownHooks();
}
