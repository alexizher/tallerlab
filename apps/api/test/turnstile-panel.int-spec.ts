import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';

describe('Turnstile en el panel de plataforma (integración HTTP)', () => {
  let app: NestExpressApplication;
  const login = '/plataforma/admin/sesion';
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

  it('expone la clave pública y exige un token antes de comprobar credenciales', async () => {
    const verificar = vi.spyOn(globalThis, 'fetch');
    await request(app.getHttpServer())
      .get('/plataforma/turnstile')
      .expect(200, { siteKey: 'sitekey-ficticia' });
    await request(app.getHttpServer()).post(login).send(datos).expect(403);
    expect(verificar).not.toHaveBeenCalled();
  });

  it('acepta únicamente la acción y el host del formulario', async () => {
    const verificar = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ success: true, hostname: 'otro.example.test', action: 'login_plataforma' }),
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
          action: 'login_plataforma',
        }),
      );
    const intentar = (token: string) =>
      request(app.getHttpServer()).post(login).set('X-Turnstile-Token', token).send(datos);
    await intentar('token-host-incorrecto').expect(403);
    await intentar('token-accion-incorrecta').expect(403);
    await intentar('token-valido').expect(401);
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
});
