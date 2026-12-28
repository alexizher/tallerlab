import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';

describe('GET /health (integración)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 200 con la base de datos disponible y cabeceras de seguridad', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body).toEqual({ status: 'ok', database: 'ok', version: 'dev', commit: 'local' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('responde 503 si la base de datos no responde', async () => {
    const prisma = app.get(PrismaPlataforma);
    const spy = vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('sin conexión'));

    const res = await request(app.getHttpServer()).get('/health').expect(503);

    expect(res.body).toEqual({ status: 'error', database: 'unreachable' });
    spy.mockRestore();
  });

  it('responde 404 en JSON para rutas inexistentes', async () => {
    const res = await request(app.getHttpServer()).get('/no-existe').expect(404);

    expect(res.body).toMatchObject({ statusCode: 404 });
  });
});
