import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

describe('Turnstile (integración HTTP)', () => {
  let app: NestExpressApplication;
  const registro = '/plataforma/registro';
  const datos = { email: 'sin-cuenta@turnstile.example.test', password: 'Clave-de-prueba-000' };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(
        loadEnv({
          ...process.env,
          APP_URL: 'https://tallerlab.example.test',
          APP_URL_POR_TALLER: 'true',
          TURNSTILE_SITE_KEY: 'sitekey-ficticia',
          TURNSTILE_SECRET_KEY: 'secreto-ficticio-de-turnstile',
        }),
      )
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => app.close());
  afterEach(() => vi.restoreAllMocks());

  it('expone la clave pública y exige un token antes de validar la solicitud', async () => {
    const verificar = vi.spyOn(globalThis, 'fetch');
    await request(app.getHttpServer())
      .get('/plataforma/turnstile')
      .expect(200, { siteKey: 'sitekey-ficticia' });
    await request(app.getHttpServer()).post(registro).send(datos).expect(403);
    expect(verificar).not.toHaveBeenCalled();
  });

  it('acepta únicamente la acción y el host del formulario', async () => {
    const verificar = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ success: true, hostname: 'otro.example.test', action: 'registro_taller' }),
      )
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          hostname: 'tallerlab.example.test',
          action: 'login_taller',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          hostname: 'tallerlab.example.test',
          action: 'registro_taller',
        }),
      );
    const intentar = (token: string) =>
      request(app.getHttpServer()).post(registro).set('X-Turnstile-Token', token).send(datos);
    await intentar('token-host-incorrecto').expect(403);
    await intentar('token-accion-incorrecta').expect(403);
    await intentar('token-valido').expect(400);
    expect(verificar).toHaveBeenLastCalledWith(
      'http://127.0.0.1:4010/api/turnstile/siteverify',
      expect.objectContaining({
        method: 'POST',
        body: new URLSearchParams({
          secret: 'secreto-ficticio-de-turnstile',
          response: 'token-valido',
        }),
      }),
    );
  });

  it('vincula la solicitud de un taller a su propio subdominio y falla cerrado si el captcha no responde', async () => {
    const taller = await crearTallerDePrueba(app.get(PrismaPlataforma), 'captcha-taller');
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          hostname: 'tallerlab.example.test',
          action: 'login_taller',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          hostname: 'captcha-taller.tallerlab.example.test',
          action: 'login_taller',
        }),
      )
      .mockRejectedValueOnce(new Error('Sin conexión'));
    const intentar = (token: string) =>
      conTaller(app.getHttpServer(), taller.slug)
        .post('/auth/login')
        .set('X-Turnstile-Token', token)
        .send(datos);
    await intentar('token-del-dominio-raiz').expect(403);
    await intentar('token-del-taller').expect(401);
    await intentar('token-sin-verificacion').expect(503);
  });
});
