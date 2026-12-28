import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { Argon2Hasher } from '../src/modules/identidad/infrastructure/argon2-hasher.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearPersonal, crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const CLAVE = 'clave-larga-de-prueba';

describe('Sesión por taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let hash: string;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    hash = await new Argon2Hasher().hash(CLAVE);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, refresh_token, auditoria CASCADE`;
  });

  const en = (slug: string) => conTaller(app.getHttpServer(), slug);

  const entrar = (slug: string, email: string) =>
    en(slug).post('/auth/login').send({ email, password: CLAVE });

  it('el personal entra solo al taller donde tiene membresía', async () => {
    const a = await crearTallerDePrueba(prisma, 'sesion-a');
    await crearTallerDePrueba(prisma, 'sesion-b');
    await crearPersonal(prisma, a.tallerId, 'meca@a.example', 'MECANICO', { hashPassword: hash });

    const res = await entrar('sesion-a', 'meca@a.example').expect(200);
    expect(res.body.usuario.rol).toBe('MECANICO');
    await entrar('sesion-b', 'meca@a.example').expect(401);
  });

  it('un token del taller A es rechazado en el subdominio del taller B', async () => {
    const a = await crearTallerDePrueba(prisma, 'sesion-a');
    await crearTallerDePrueba(prisma, 'sesion-b');

    await en('sesion-a').get('/usuarios/personal').set('Authorization', a.admin.token).expect(200);
    await en('sesion-b').get('/usuarios/personal').set('Authorization', a.admin.token).expect(401);
  });

  it('desactivar personal en A corta solo su acceso y sus sesiones en A', async () => {
    const a = await crearTallerDePrueba(prisma, 'sesion-a');
    const b = await crearTallerDePrueba(prisma, 'sesion-b');
    const email = 'recepcion@compartida.example';
    const usuario = await crearPersonal(prisma, a.tallerId, email, 'RECEPCION', {
      hashPassword: hash,
    });
    await crearPersonal(prisma, b.tallerId, email, 'RECEPCION');
    const loginA = await entrar(a.slug, email).expect(200);
    const loginB = await entrar(b.slug, email).expect(200);
    const cookieA = loginA.headers['set-cookie'] as unknown as string[];
    const cookieB = loginB.headers['set-cookie'] as unknown as string[];
    const tokenA = `Bearer ${loginA.body.accessToken as string}`;
    const tokenB = `Bearer ${loginB.body.accessToken as string}`;
    const acceso = (slug: string, token: string) =>
      en(slug).get('/notificaciones/canales').set('Authorization', token);
    const cambiar = (activo: boolean) =>
      en(a.slug)
        .patch(`/usuarios/${usuario}/activo`)
        .set('Authorization', a.admin.token)
        .send({ activo });

    await acceso(a.slug, tokenA).expect(200);
    await cambiar(false).expect(204);

    await acceso(a.slug, tokenA).expect(401);
    await en(a.slug).post('/auth/refresh').set('Cookie', cookieA).expect(401);
    await entrar(a.slug, email).expect(401);
    await acceso(b.slug, tokenB).expect(200);
    await en(b.slug).post('/auth/refresh').set('Cookie', cookieB).expect(200);
    await entrar(b.slug, email).expect(200);

    const personalA = await en(a.slug)
      .get('/usuarios/personal')
      .set('Authorization', a.admin.token)
      .expect(200);
    const personalB = await en(b.slug)
      .get('/usuarios/personal')
      .set('Authorization', b.admin.token)
      .expect(200);
    expect(personalA.body).toContainEqual(expect.objectContaining({ id: usuario, activo: false }));
    expect(personalB.body).toContainEqual(expect.objectContaining({ id: usuario, activo: true }));
    await cambiar(true).expect(204);
    await entrar(a.slug, email).expect(200);
    await en(a.slug).post('/auth/refresh').set('Cookie', cookieA).expect(401);
  });

  it('renovar la sesión con el refresh de A en el subdominio de B da 401', async () => {
    const a = await crearTallerDePrueba(prisma, 'sesion-a');
    await crearTallerDePrueba(prisma, 'sesion-b');
    await crearPersonal(prisma, a.tallerId, 'meca@a.example', 'MECANICO', { hashPassword: hash });
    const login = await entrar('sesion-a', 'meca@a.example').expect(200);
    const cookie = login.headers['set-cookie'] as unknown as string[];
    expect(cookie.join(';')).not.toMatch(/Domain=/i);

    await en('sesion-b').post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('el superadmin entra a cualquier taller con rol SUPERADMIN y queda auditado', async () => {
    const a = await crearTallerDePrueba(prisma, 'sesion-a');
    const b = await crearTallerDePrueba(prisma, 'sesion-b');
    await prisma.usuario.create({
      data: { email: 'soporte@tallerlab.example', superadmin: true, hashPassword: hash },
    });

    for (const t of [a, b]) {
      const res = await entrar(t.slug, 'soporte@tallerlab.example').expect(200);
      expect(res.body.usuario.rol).toBe('SUPERADMIN');
      await en(t.slug)
        .get('/usuarios/personal')
        .set('Authorization', `Bearer ${res.body.accessToken as string}`)
        .expect(200);
    }
    const auditados = await prisma.auditoria.findMany({
      where: { accion: 'LOGIN', usuario: { email: 'soporte@tallerlab.example' } },
      select: { tallerId: true, datos: true },
    });
    expect(auditados.map((x) => x.tallerId).sort()).toEqual([a.tallerId, b.tallerId].sort());
    expect(auditados[0]?.datos).toMatchObject({ rol: 'SUPERADMIN' });
  });

  it('suspende el acceso de inmediato y lo restaura al activar el taller', async () => {
    const taller = await crearTallerDePrueba(prisma, 'sesion-cierre-piloto');
    const vitrina = () => en(taller.slug).get('/configuracion/vitrina');
    await vitrina().expect(200);

    await prisma.taller.update({ where: { id: taller.tallerId }, data: { estado: 'SUSPENDIDO' } });

    await vitrina()
      .expect(403)
      .expect(({ body }) => {
        expect(body.code).toBe('TALLER_SUSPENDIDO');
      });
    await en(taller.slug)
      .get('/usuarios/personal')
      .set('Authorization', taller.admin.token)
      .expect(403);

    await prisma.taller.update({ where: { id: taller.tallerId }, data: { estado: 'ACTIVO' } });
    await vitrina().expect(200);
  });

  it('una petición con un slug que no existe da 404 TALLER_NO_EXISTE', async () => {
    const res = await en('no-existe-este')
      .post('/auth/login')
      .send({ email: 'x@y.example', password: CLAVE });
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).toContain('TALLER_NO_EXISTE');
  });
});
