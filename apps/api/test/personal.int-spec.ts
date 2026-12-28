import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { CrearAdminInicial } from '../src/modules/identidad/application/crear-admin-inicial.js';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../src/modules/identidad/domain/puertos.js';
import { Argon2Hasher } from '../src/modules/identidad/infrastructure/argon2-hasher.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  conTaller,
  crearPersonal,
  crearTallerDePrueba,
  SLUG_PRUEBA,
  tallerId,
} from './apoyo/taller-de-prueba.js';

type Mensaje = Parameters<EnviadorCorreo['enviar']>[0];

const CLAVE_ADMIN = 'clave-admin-de-prueba';
const CLAVE_NUEVA = 'clave-nueva-del-mecanico';

describe('Personal del taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const correos: Mensaje[] = [];

  beforeAll(async () => {
    vi.stubEnv('APP_URL', 'https://tallerlab.example');
    vi.stubEnv('APP_URL_POR_TALLER', 'true');
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({ enviar: async (m: Mensaje) => void correos.push(m) })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  let tokenAdmin: string;
  let adminId: string;

  beforeEach(async () => {
    correos.length = 0;
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, enlace_clave, refresh_token, auditoria CASCADE`;
    const admin = await prisma.usuario.create({
      data: {
        email: 'admin@taller.example',
        membresias: { create: { tallerId, rol: 'ADMIN' } },
        hashPassword: await new Argon2Hasher().hash(CLAVE_ADMIN),
      },
    });
    adminId = admin.id;
    tokenAdmin = await entrar('admin@taller.example', CLAVE_ADMIN);
  });

  const http = () => conTaller(app.getHttpServer());

  async function entrar(email: string, password: string): Promise<string> {
    const res = await http().post('/auth/login').send({ email, password }).expect(200);
    return res.body.accessToken as string;
  }

  function tokenDelCorreo(): string {
    return /definir-clave#(\S+)/.exec(correos.at(-1)?.texto ?? '')?.[1] ?? '';
  }

  async function crearMecanico(email = 'juan@taller.example') {
    const res = await http()
      .post('/usuarios/personal')
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ nombre: 'Juan Pérez', email, rol: 'MECANICO' })
      .expect(201);
    return res.body.id as string;
  }

  it('el admin crea un mecánico y le llega el enlace para poner su contraseña', async () => {
    const id = await crearMecanico();

    expect(correos.at(-1)?.para).toBe('juan@taller.example');
    expect(tokenDelCorreo().length).toBeGreaterThan(20);
    expect(correos.at(-1)?.texto).toContain(
      `https://${SLUG_PRUEBA}.tallerlab.example/definir-clave#${tokenDelCorreo()}`,
    );
    const lista = await http()
      .get('/usuarios/personal')
      .auth(tokenAdmin, { type: 'bearer' })
      .expect(200);
    expect(lista.body).toContainEqual({
      id,
      nombre: 'Juan Pérez',
      email: 'juan@taller.example',
      rol: 'MECANICO',
      activo: true,
      claveDefinida: false,
    });
    // En la lista para asignar órdenes sale con su nombre.
    const mecanicos = await http()
      .get('/ordenes/mecanicos')
      .auth(tokenAdmin, { type: 'bearer' })
      .expect(200);
    expect(mecanicos.body).toContainEqual({ id, nombre: 'Juan Pérez' });
  });

  it('el correo del enlace lleva el nombre del taller configurado', async () => {
    await prisma.configuracionTaller.deleteMany();
    await prisma.configuracionTaller.create({ data: { tallerId, nombre: 'Taller Prueba' } });
    await crearMecanico();

    const correo = correos.at(-1);
    expect(correo?.asunto).toBe('Pon tu contraseña de Taller Prueba');
    expect(correo?.texto).toContain('poner tu contraseña de Taller Prueba:');
    expect(`${correo?.asunto}${correo?.texto}`).not.toContain('TallerLab');
  });

  it('con el enlace pone su contraseña y entra; el enlace no sirve dos veces', async () => {
    await crearMecanico();
    const token = tokenDelCorreo();

    await http().post('/auth/clave').send({ token, password: CLAVE_NUEVA }).expect(204);
    await entrar('juan@taller.example', CLAVE_NUEVA);

    const otraVez = await http()
      .post('/auth/clave')
      .send({ token, password: 'otra-clave-mas-larga' })
      .expect(400);
    expect(otraVez.body.message).toMatch(/ya se usó/);
  });

  it('rechaza un enlace inventado y una contraseña corta', async () => {
    await http()
      .post('/auth/clave')
      .send({ token: 'x'.repeat(43), password: CLAVE_NUEVA })
      .expect(400);
    await crearMecanico();
    await http()
      .post('/auth/clave')
      .send({ token: tokenDelCorreo(), password: 'corta' })
      .expect(400);
  });

  it('un enlace nuevo anula el anterior', async () => {
    const id = await crearMecanico();
    const viejo = tokenDelCorreo();
    await http()
      .post(`/usuarios/${id}/enlace-clave`)
      .auth(tokenAdmin, { type: 'bearer' })
      .expect(202);

    await http().post('/auth/clave').send({ token: viejo, password: CLAVE_NUEVA }).expect(400);
    await http()
      .post('/auth/clave')
      .send({ token: tokenDelCorreo(), password: CLAVE_NUEVA })
      .expect(204);
  });

  it('el admin no manda enlaces al personal de otro taller ni al superadmin', async () => {
    const otro = await crearTallerDePrueba(prisma, 'enlace-otro');
    const ajeno = await crearPersonal(prisma, otro.tallerId, 'ajeno@otro.example', 'MECANICO');
    await prisma.enlaceClave.create({
      data: {
        usuarioId: ajeno,
        hash: 'hash-pendiente-de-b',
        expiraEn: new Date(Date.now() + 86_400_000),
      },
    });
    const soporte = await prisma.usuario.create({
      data: { email: 'soporte@tallerlab.example', superadmin: true },
    });
    correos.length = 0;

    const inexistente = await http()
      .post('/usuarios/00000000-0000-4000-8000-000000000000/enlace-clave')
      .auth(tokenAdmin, { type: 'bearer' })
      .expect(404);
    for (const id of [ajeno, soporte.id]) {
      const res = await http()
        .post(`/usuarios/${id}/enlace-clave`)
        .auth(tokenAdmin, { type: 'bearer' })
        .expect(404);
      expect(res.body).toEqual(inexistente.body);
    }
    expect(correos).toHaveLength(0);
    expect(await prisma.enlaceClave.findMany({ where: { usuarioId: ajeno } })).toEqual([
      expect.objectContaining({ hash: 'hash-pendiente-de-b', usadoEn: null }),
    ]);
  });

  it('no repite correos', async () => {
    await crearMecanico();
    await http()
      .post('/usuarios/personal')
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ nombre: 'Otro', email: 'JUAN@taller.example', rol: 'RECEPCION' })
      .expect(409);
  });

  it('desactivado ya no entra; al admin y a uno mismo no se les desactiva', async () => {
    const id = await crearMecanico();
    await http().post('/auth/clave').send({ token: tokenDelCorreo(), password: CLAVE_NUEVA });

    await http()
      .patch(`/usuarios/${id}/activo`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ activo: false })
      .expect(204);
    await http()
      .post('/auth/login')
      .send({ email: 'juan@taller.example', password: CLAVE_NUEVA })
      .expect(401);
    await http()
      .patch(`/usuarios/${adminId}/activo`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ activo: false })
      .expect(400);
  });

  it('solo el admin maneja el personal', async () => {
    await crearMecanico();
    await http().post('/auth/clave').send({ token: tokenDelCorreo(), password: CLAVE_NUEVA });
    const tokenMecanico = await entrar('juan@taller.example', CLAVE_NUEVA);

    await http().get('/usuarios/personal').auth(tokenMecanico, { type: 'bearer' }).expect(403);
    await http()
      .post('/usuarios/personal')
      .auth(tokenMecanico, { type: 'bearer' })
      .send({ nombre: 'Intruso', email: 'x@taller.example', rol: 'MECANICO' })
      .expect(403);
  });

  it('con contraseña nueva se cierran las sesiones abiertas', async () => {
    const id = await crearMecanico();
    await http().post('/auth/clave').send({ token: tokenDelCorreo(), password: CLAVE_NUEVA });
    const sesion = await http()
      .post('/auth/login')
      .send({ email: 'juan@taller.example', password: CLAVE_NUEVA })
      .expect(200);
    const cookie = sesion.headers['set-cookie'] as unknown as string[];

    await http().post(`/usuarios/${id}/enlace-clave`).auth(tokenAdmin, { type: 'bearer' });
    await http()
      .post('/auth/clave')
      .send({ token: tokenDelCorreo(), password: 'otra-clave-del-mecanico' })
      .expect(204);

    await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('al quitar el acceso se anulan sus sesiones y su enlace pendiente', async () => {
    const id = await crearMecanico();
    const enlace = tokenDelCorreo();

    await http()
      .patch(`/usuarios/${id}/activo`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ activo: false })
      .expect(204);
    await http()
      .patch(`/usuarios/${id}/activo`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ activo: true })
      .expect(204);

    await http().post('/auth/clave').send({ token: enlace, password: CLAVE_NUEVA }).expect(400);
  });
  it('al suspender una membresía se conserva el enlace de clave del otro taller', async () => {
    const otro = await crearTallerDePrueba(prisma, 'clave-personal-compartido');
    const id = await crearMecanico();
    await prisma.membresia.create({
      data: { usuarioId: id, tallerId: otro.tallerId, rol: 'MECANICO' },
    });
    const enOtro = () => conTaller(app.getHttpServer(), otro.slug);
    await enOtro()
      .post(`/usuarios/${id}/enlace-clave`)
      .set('Authorization', otro.admin.token)
      .expect(202);
    const token = tokenDelCorreo();

    await http()
      .patch(`/usuarios/${id}/activo`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ activo: false })
      .expect(204);

    await http().post('/auth/clave').send({ token, password: CLAVE_NUEVA }).expect(400);
    await enOtro().post('/auth/clave').send({ token, password: CLAVE_NUEVA }).expect(204);
    await enOtro()
      .post('/auth/login')
      .send({ email: 'juan@taller.example', password: CLAVE_NUEVA })
      .expect(200);
  });

  async function mecanicoConClave(email = 'juan@taller.example') {
    const id = await crearMecanico(email);
    await http().post('/auth/clave').send({ token: tokenDelCorreo(), password: CLAVE_NUEVA });
    return id;
  }

  it('el admin hace administrador a un mecánico, que entra con ese rol', async () => {
    const id = await mecanicoConClave();

    await http()
      .patch(`/usuarios/${id}/rol`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ rol: 'ADMIN' })
      .expect(204);

    const tokenNuevoAdmin = await entrar('juan@taller.example', CLAVE_NUEVA);
    await http().get('/usuarios/personal').auth(tokenNuevoAdmin, { type: 'bearer' }).expect(200);
  });

  it('el admin oculto no aparece en el personal y otro admin no puede tocarlo', async () => {
    await prisma.usuario.update({ where: { id: adminId }, data: { superadmin: true } });
    const id = await mecanicoConClave();
    await http()
      .patch(`/usuarios/${id}/rol`)
      .auth(tokenAdmin, { type: 'bearer' })
      .send({ rol: 'ADMIN' })
      .expect(204);
    const tokenDueno = await entrar('juan@taller.example', CLAVE_NUEVA);

    const lista = await http()
      .get('/usuarios/personal')
      .auth(tokenDueno, { type: 'bearer' })
      .expect(200);
    expect(lista.body.map((p: { id: string }) => p.id)).toEqual([id]);
    await http()
      .patch(`/usuarios/${adminId}/rol`)
      .auth(tokenDueno, { type: 'bearer' })
      .send({ rol: 'MECANICO' })
      .expect(409);
    await http()
      .patch(`/usuarios/${adminId}/activo`)
      .auth(tokenDueno, { type: 'bearer' })
      .send({ activo: false })
      .expect(400);
  });

  it('el admin inicial se crea oculto y toma el correo nuevo de ADMIN_EMAIL', async () => {
    await prisma.$executeRaw`TRUNCATE usuario CASCADE`;
    const crear = app.get(CrearAdminInicial);

    expect(await crear.ejecutar({ email: 'yo@correo.example', password: CLAVE_ADMIN })).toBe(
      'CREADO',
    );
    const creado = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'yo@correo.example' },
    });
    expect(creado).toMatchObject({ superadmin: true });
    expect(await prisma.membresia.count({ where: { usuarioId: creado.id } })).toBe(0);

    expect(await crear.ejecutar({ email: 'nuevo@correo.example', password: 'otra' })).toBe(
      'CORREO_ACTUALIZADO',
    );
    await entrar('nuevo@correo.example', CLAVE_ADMIN);
    expect(await crear.ejecutar({ email: 'nuevo@correo.example', password: 'otra' })).toBe(
      'YA_EXISTE',
    );
  });

  it('si ADMIN_EMAIL ya es de una cuenta, esa cuenta pasa a ser el superadmin', async () => {
    await prisma.$executeRaw`TRUNCATE usuario CASCADE`;
    const cuenta = await prisma.usuario.create({ data: { email: 'yo@correo.example' } });

    expect(
      await app.get(CrearAdminInicial).ejecutar({ email: 'yo@correo.example', password: 'x' }),
    ).toBe('MARCADO');
    expect(await prisma.usuario.findUniqueOrThrow({ where: { id: cuenta.id } })).toMatchObject({
      superadmin: true,
    });
  });

  it('quien olvidó la contraseña pide el enlace con su correo', async () => {
    await mecanicoConClave();
    correos.length = 0;

    await http().post('/auth/olvide-clave').send({ email: 'JUAN@taller.example' }).expect(202);
    await vi.waitFor(() => expect(correos.at(-1)?.para).toBe('juan@taller.example'));
    await http()
      .post('/auth/clave')
      .send({ token: tokenDelCorreo(), password: 'clave-recuperada-123' })
      .expect(204);
    await entrar('juan@taller.example', 'clave-recuperada-123');
  });

  it('pedir el enlace con un correo ajeno responde igual y no manda nada', async () => {
    await http().post('/auth/olvide-clave').send({ email: 'nadie@taller.example' }).expect(202);
    await http().post('/auth/olvide-clave').send({ email: 'no-es-correo' }).expect(400);
    expect(correos).toHaveLength(0);
  });
});
