import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  CLIENTE_TELEGRAM,
  type ClienteTelegram,
} from '../src/modules/notificaciones/domain/telegram.js';
import {
  USUARIO_REPOSITORIO,
  type UsuarioRepositorio,
} from '../src/modules/identidad/domain/puertos.js';
import {
  CLIENTE_REPOSITORIO,
  type ClienteRepositorio,
} from '../src/modules/clientes/domain/puertos.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import { conTaller, crearTallerDePrueba, numeroOrden } from './apoyo/taller-de-prueba.js';

const SECRETO = 'telegram-webhook-para-pruebas';
const RUTA = '/notificaciones/telegram';

describe('Telegram (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const enviar = vi.fn<ClienteTelegram['enviar']>();
  let actualizacion = 100;
  const hoy = () => Math.floor(Date.now() / 1_000);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({
        ...loadEnv(process.env),
        TELEGRAM_BOT_TOKEN: '123:pruebas',
        TELEGRAM_BOT_USUARIO: 'tallerlab_test_bot',
        TELEGRAM_WEBHOOK_SECRET: SECRETO,
      })
      .overrideProvider(CLIENTE_TELEGRAM)
      .useValue({ enviar })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => app.close());

  it('una contraseña nueva quita el Telegram vinculado y el código pendiente', async () => {
    const t = await crearTallerDePrueba(prisma, `tg-${randomUUID().slice(0, 8)}`);
    await prisma.usuario.update({
      where: { id: t.admin.id },
      data: { telegramChatId: '350098', telegramCodigoHash: `hash-${t.admin.id}` },
    });
    await app.get<UsuarioRepositorio>(USUARIO_REPOSITORIO).definirClave(t.admin.id, 'hash-nuevo');
    expect(await prisma.usuario.findUniqueOrThrow({ where: { id: t.admin.id } })).toMatchObject({
      hashPassword: 'hash-nuevo',
      telegramChatId: null,
      telegramCodigoHash: null,
    });

    // El token de acceso emitido antes del cambio sigue vivo unos minutos: no puede vincular.
    const vincular = () =>
      conTaller(app.getHttpServer(), t.slug)
        .post(`${RUTA}/vincular`)
        .set('Authorization', t.admin.token);
    const rechazo = await vincular().expect(403);
    expect(rechazo.body.message).toMatch(/contraseña/);
    await prisma.usuario.update({
      where: { id: t.admin.id },
      data: { telegramBloqueadoHasta: new Date(Date.now() - 1) },
    });
    await vincular().expect(201);
  });

  it('corregir el correo de un cliente quita el Telegram y cierra sus sesiones; guardar el mismo no', async () => {
    const t = await crearTallerDePrueba(prisma, `tg-${randomUUID().slice(0, 8)}`);
    const { email } = await prisma.usuario.update({
      where: { id: t.cliente.id },
      data: { telegramChatId: '350097' },
    });
    const guardar = (correo: string | null) =>
      ContextoTaller.ejecutar(t.tallerId, () =>
        app
          .get<ClienteRepositorio>(CLIENTE_REPOSITORIO)
          .actualizar(t.cliente.clienteId, { email: correo }),
      );
    const chat = async () =>
      (await prisma.usuario.findUniqueOrThrow({ where: { id: t.cliente.id } })).telegramChatId;

    const vence = new Date(Date.now() + 60_000);
    await prisma.refreshToken.create({
      data: {
        usuarioId: t.cliente.id,
        tallerId: t.tallerId,
        hash: `sesion-${t.slug}`,
        familia: randomUUID(),
        expiraEn: vence,
      },
    });
    await prisma.codigoOtp.create({
      data: { usuarioId: t.cliente.id, hash: `otp-${t.slug}`, expiraEn: vence },
    });
    await prisma.suscripcionPush.create({
      data: {
        usuarioId: t.cliente.id,
        endpoint: `https://push.example.com/${t.slug}`,
        p256dh: 'clave',
        auth: 'auth',
      },
    });
    await prisma.enlaceClave.create({
      data: { usuarioId: t.cliente.id, hash: `enlace-${t.slug}`, expiraEn: vence },
    });
    const accesos = async () => [
      await prisma.suscripcionPush.count({ where: { usuarioId: t.cliente.id } }),
      await prisma.enlaceClave.count({ where: { usuarioId: t.cliente.id } }),
      await prisma.refreshToken.count({ where: { usuarioId: t.cliente.id } }),
      await prisma.codigoOtp.count({ where: { usuarioId: t.cliente.id } }),
    ];

    await guardar(email);
    expect(await chat()).toBe('350097');
    expect((await accesos()).every((n) => n > 0)).toBe(true);
    await guardar(`corregido-${t.slug}@example.com`);
    expect(await chat()).toBeNull();
    expect(await accesos()).toEqual([0, 0, 0, 0]);
  });

  it('borra el vínculo al atender una solicitud de borrado de datos', async () => {
    const t = await crearTallerDePrueba(prisma, `tg-${randomUUID().slice(0, 8)}`);
    await prisma.usuario.update({
      where: { id: t.cliente.id },
      data: { telegramChatId: '350099' },
    });
    await prisma.cliente.update({
      where: { id: t.cliente.clienteId },
      data: { borradoSolicitadoEn: new Date() },
    });
    await conTaller(app.getHttpServer(), t.slug)
      .post(`/clientes/${t.cliente.clienteId}/borrar-datos`)
      .set('Authorization', t.admin.token)
      .expect(204);
    const { telegramChatId } = await prisma.usuario.findUniqueOrThrow({
      where: { id: t.cliente.id },
    });
    expect(telegramChatId).toBeNull();
  });

  it('entrega por outbox al vinculado, respeta reintentos y desactiva el chat bloqueado', async () => {
    await prisma.$executeRaw`TRUNCATE outbox, evento_procesado, notificacion CASCADE`;
    const a = await crearTallerDePrueba(prisma, `tg-${randomUUID().slice(0, 8)}`);
    const http = conTaller(app.getHttpServer(), a.slug);
    const iniciar = async (token: string) => {
      const { body } = await http.post(`${RUTA}/vincular`).set('Authorization', token).expect(201);
      expect(body.url).toMatch(/\/telegram\/chat\?bot=tallerlab_test_bot&start=/);
      return new URL(body.url).searchParams.get('start');
    };
    const webhook = (text: string, id: number, secret = SECRETO) =>
      request(app.getHttpServer())
        .post(`${RUTA}/webhook`)
        .set('X-Telegram-Bot-Api-Secret-Token', secret)
        .send({
          update_id: ++actualizacion,
          message: { text, date: hoy(), chat: { id, type: 'private' } },
        });
    const status = (token: string) => http.get(RUTA).set('Authorization', token);
    const codigo = await iniciar(a.cliente.token);
    expect(codigo).toMatch(/^[\w-]{30,64}$/);
    await webhook(`/start ${codigo}`, 350001, 'incorrecto').expect(403);
    await status(a.cliente.token).expect(200, { disponible: true, vinculado: false });
    const listo = await webhook(`/start ${codigo}`, 350001).expect(200);
    expect(listo.body).toMatchObject({
      method: 'sendMessage',
      chat_id: '350001',
      text: expect.stringMatching(/^Listo/),
    });
    const usado = await webhook(`/start ${codigo}`, 350002).expect(200);
    expect(usado.body.text).toMatch(/venció o ya se usó/);
    expect(await prisma.usuario.findUniqueOrThrow({ where: { id: a.cliente.id } })).toMatchObject({
      telegramChatId: '350001',
    });

    const vencido = await iniciar(a.mecanico.token);
    await prisma.usuario.update({
      where: { id: a.mecanico.id },
      data: { telegramCodigoVenceEn: new Date(0) },
    });
    await webhook(`/start ${vencido}`, 350003).expect(200);
    await status(a.mecanico.token).expect(200, { disponible: true, vinculado: false });

    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'TEL12A',
        marca: 'MXT',
        modelo: 'QTR',
        cilindraje: 125,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId: a.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        mecanicoId: a.mecanico.id,
        estado: 'EN_DIAGNOSTICO',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'firma',
      },
    });
    const evento = () =>
      prisma.outbox.create({
        data: {
          id: randomUUID(),
          tallerId: a.tallerId,
          tipo: 'ordenes.estado_cambiado',
          agregadoId: orden.id,
          payload: { a: 'EN_DIAGNOSTICO' },
          ocurridoEn: new Date(),
        },
      });
    const fila = await evento();
    enviar.mockResolvedValueOnce({ tipo: 'REINTENTAR', esperaMs: 120_000 });
    await app.get(OutboxDispatcher).dispatchBatch();
    expect(enviar).toHaveBeenCalledExactlyOnceWith('350001', expect.stringContaining('TEL12A'), []);
    const pendiente = await prisma.outbox.findUniqueOrThrow({ where: { id: fila.id } });
    expect(pendiente.procesadoEn).toBeNull();
    expect(pendiente.proximoIntentoEn?.getTime()).toBeGreaterThan(Date.now() + 90_000);
    await prisma.outbox.update({ where: { id: fila.id }, data: { proximoIntentoEn: new Date(0) } });
    await prisma.telegramLimite.update({ where: { id: 1 }, data: { proximoEnvio: new Date(0) } });
    await prisma.usuario.update({
      where: { id: a.cliente.id },
      data: { telegramProximoEnvio: null },
    });
    enviar.mockResolvedValueOnce({ tipo: 'ENVIADO' });
    await app.get(OutboxDispatcher).dispatchBatch();
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(
      await prisma.notificacion.count({
        where: { eventoId: fila.id, canal: 'TELEGRAM', enviadaEn: { not: null } },
      }),
    ).toBe(1);

    await webhook('/stop', 350001).expect(200);
    await status(a.cliente.token).expect(200, { disponible: true, vinculado: false });
    await evento();
    await app.get(OutboxDispatcher).dispatchBatch();
    expect(enviar).toHaveBeenCalledTimes(2);

    const nuevo = await iniciar(a.cliente.token);
    await webhook(`/start ${nuevo}`, 350001).expect(200);
    await prisma.telegramLimite.update({ where: { id: 1 }, data: { proximoEnvio: new Date(0) } });
    enviar.mockResolvedValueOnce({ tipo: 'BLOQUEADO' });
    await evento();
    await app.get(OutboxDispatcher).dispatchBatch();
    expect(enviar).toHaveBeenCalledTimes(3);
    await status(a.cliente.token).expect(200, { disponible: true, vinculado: false });

    const admin = await iniciar(a.admin.token);
    await webhook(`/start ${admin}`, 350020).expect(200);
    await http.delete(RUTA).set('Authorization', a.admin.token).expect(204);
    await status(a.admin.token).expect(200, { disponible: true, vinculado: false });
  });
});
