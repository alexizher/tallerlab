import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  SESIONES_PLATAFORMA,
  type SesionesPlataforma,
} from '../src/modules/plataforma/domain/panel-plataforma.js';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../src/shared/domain/index.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, firmarToken } from './apoyo/taller-de-prueba.js';

const RUTA = '/plataforma/admin/usuarios';
const DOMINIO = 'usuarios-panel.test';
const CLAVE = 'Clave-de-prueba-2026';
type Correo = Parameters<EnviadorCorreo['enviar']>[0];

describe('Usuarios del panel (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let operadora: string;
  let autorizacion: string;
  let fallaCorreo = false;
  const correos: Correo[] = [];
  const http = () => request(app.getHttpServer());
  const principal = `principal@${DOMINIO}`;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({ ...loadEnv(process.env), ADMIN_EMAIL: principal, APP_URL: 'https://raiz.test' })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: async (correo: Correo) => {
          if (fallaCorreo) throw new Error('correo caído');
          correos.push(correo);
        },
      })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    const propios = { email: { endsWith: `@${DOMINIO}` } };
    await prisma.auditoria.deleteMany({ where: { usuario: propios } });
    await prisma.refreshToken.deleteMany({ where: { usuario: propios } });
    await prisma.usuario.deleteMany({ where: propios });
    const cuenta = await prisma.usuario.create({
      data: { email: `operadora@${DOMINIO}`, superadmin: true, hashPassword: 'x' },
    });
    operadora = cuenta.id;
    autorizacion = `Bearer ${await app.get<SesionesPlataforma>(SESIONES_PLATAFORMA).emitir(operadora)}`;
    correos.length = 0;
    fallaCorreo = false;
  });

  const crear = (email: string) =>
    http().post(RUTA).set('Authorization', autorizacion).send({ nombre: 'Luz Mora', email });
  const cambiarAcceso = (id: string, activo: boolean) =>
    http().patch(`${RUTA}/${id}/activo`).set('Authorization', autorizacion).send({ activo });
  const buscar = (email: string) => prisma.usuario.findUniqueOrThrow({ where: { email } });
  const tokenDelCorreo = () => correos.at(-1)!.texto.match(/#(\S+)/)![1]!;
  // Una dirección por llamada: los intentos se limitan por IP.
  let llamadas = 0;
  const desdeOtraIp = (ruta: string) =>
    http().post(ruta).set('X-Forwarded-For', `10.0.8.${++llamadas}`);

  it('invita por correo, y esa persona pone su contraseña y entra', async () => {
    const email = `luz@${DOMINIO}`;
    const { body } = await crear(` Luz@${DOMINIO} `).expect(201);

    expect(body.correoEnviado).toBe(true);
    expect(body.usuarios).toContainEqual(
      expect.objectContaining({ email, activo: true, claveDefinida: false, esPropia: false }),
    );
    expect(JSON.stringify(body)).not.toContain('hashPassword');
    expect(correos).toHaveLength(1);
    expect(correos[0]!.para).toBe(email);
    expect(correos[0]!.texto).toContain('https://raiz.test/plataforma/clave#');

    const cuerpo = { token: tokenDelCorreo(), password: CLAVE };
    await desdeOtraIp('/plataforma/admin/clave').send(cuerpo).expect(204);
    await desdeOtraIp('/plataforma/admin/clave').send(cuerpo).expect(400);
    await desdeOtraIp('/plataforma/admin/sesion').send({ email, password: CLAVE }).expect(200);

    const { id } = await buscar(email);
    await expect(
      prisma.auditoria.count({
        where: {
          usuarioId: operadora,
          accion: 'PLATAFORMA_CREAR_USUARIO_PANEL',
          entidadId: id,
        },
      }),
    ).resolves.toBe(1);
  });

  it('no convierte en administradora la cuenta que alguien ya tiene en un taller', async () => {
    const taller = await crearTallerDePrueba(prisma, 'usuarios-panel-taller');
    const { email } = await prisma.usuario.findUniqueOrThrow({ where: { id: taller.admin.id } });

    await crear(email!).expect(409);

    await expect(buscar(email!)).resolves.toMatchObject({ superadmin: false });
    expect(correos).toHaveLength(0);
  });

  it('un enlace del personal de un taller no sirve en el panel', async () => {
    const taller = await crearTallerDePrueba(prisma, 'usuarios-panel-taller');
    const { createHash } = await import('node:crypto');
    const token = 'token-de-personal-de-un-taller-123456';
    const hash = createHash('sha256').update(token).digest('hex');
    await prisma.enlaceClave.deleteMany({ where: { hash } });
    await prisma.enlaceClave.create({
      data: { usuarioId: taller.admin.id, hash, expiraEn: new Date(Date.now() + 60_000) },
    });

    await desdeOtraIp('/plataforma/admin/clave').send({ token, password: CLAVE }).expect(400);

    await expect(prisma.enlaceClave.findUnique({ where: { hash } })).resolves.toMatchObject({
      usadoEn: null,
    });
  });

  it('al quitar el acceso, la sesión abierta y el enlace pendiente dejan de servir', async () => {
    await crear(`luz@${DOMINIO}`).expect(201);
    const token = tokenDelCorreo();
    const { id } = await buscar(`luz@${DOMINIO}`);
    const suya = `Bearer ${await app.get<SesionesPlataforma>(SESIONES_PLATAFORMA).emitir(id)}`;
    await http().get(RUTA).set('Authorization', suya).expect(200);

    await cambiarAcceso(id, false).expect(200);

    await http().get(RUTA).set('Authorization', suya).expect(401);
    await desdeOtraIp('/plataforma/admin/clave').send({ token, password: CLAVE }).expect(400);
    await http().post(`${RUTA}/${id}/enlace-clave`).set('Authorization', autorizacion).expect(409);
    await cambiarAcceso(id, true).expect(200);
    await http().get(RUTA).set('Authorization', suya).expect(200);
  });

  it('al quitar el acceso, su token de soporte dentro de un taller se rechaza enseguida', async () => {
    const taller = await crearTallerDePrueba(prisma, 'usuarios-panel-taller');
    await crear(`luz@${DOMINIO}`).expect(201);
    const { id } = await buscar(`luz@${DOMINIO}`);
    const soporte = await firmarToken({ id, rol: 'SUPERADMIN', tallerId: taller.tallerId });
    const enTaller = () =>
      conTaller(app.getHttpServer(), taller.slug)
        .get('/usuarios/personal')
        .set('Authorization', soporte);
    await enTaller().expect(200);

    await cambiarAcceso(id, false).expect(200);

    await enTaller().expect(401);
  });

  it('nadie se quita el acceso a sí mismo ni se lo quita a la cuenta principal', async () => {
    const dueno = await prisma.usuario.create({ data: { email: principal, superadmin: true } });

    await cambiarAcceso(operadora, false).expect(409);
    await cambiarAcceso(dueno.id, false).expect(409);

    await expect(buscar(principal)).resolves.toMatchObject({ activo: true });
  });

  it('no toca a quien no es del panel', async () => {
    const taller = await crearTallerDePrueba(prisma, 'usuarios-panel-taller');

    await cambiarAcceso(taller.admin.id, false).expect(404);
    await http()
      .post(`${RUTA}/${taller.admin.id}/enlace-clave`)
      .set('Authorization', autorizacion)
      .expect(404);
  });

  it('si el correo no sale, la cuenta queda y el enlace se puede reenviar', async () => {
    fallaCorreo = true;
    const { body } = await crear(`luz@${DOMINIO}`).expect(201);
    expect(body.correoEnviado).toBe(false);
    fallaCorreo = false;

    const { id } = await buscar(`luz@${DOMINIO}`);
    await http().post(`${RUTA}/${id}/enlace-clave`).set('Authorization', autorizacion).expect(204);
    expect(
      await prisma.auditoria.count({
        where: { entidadId: id, accion: 'PLATAFORMA_ENVIAR_ENLACE_PANEL', usuarioId: operadora },
      }),
    ).toBe(1);
    expect(correos).toHaveLength(1);
  });

  it('exige sesión del panel y datos válidos', async () => {
    const taller = await crearTallerDePrueba(prisma, 'usuarios-panel-taller');
    for (const cabecera of ['', taller.admin.token]) {
      await http().get(RUTA).set('Authorization', cabecera).expect(401);
      await http().post(RUTA).set('Authorization', cabecera).send({}).expect(401);
      await http().patch(`${RUTA}/${operadora}/activo`).set('Authorization', cabecera).expect(401);
      await http()
        .post(`${RUTA}/${operadora}/enlace-clave`)
        .set('Authorization', cabecera)
        .expect(401);
    }
    await crear('no-es-un-correo').expect(400);
  });
});
