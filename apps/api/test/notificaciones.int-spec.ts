import { createHmac } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  type Canal,
  CANALES,
  type CanalNotificacion,
} from '../src/modules/notificaciones/domain/puertos.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import { conTaller, tallerId } from './apoyo/taller-de-prueba.js';

const SECRETO = 'secreto-de-la-app-de-meta-para-pruebas';

describe('Notificaciones (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const enviados: { canal: Canal; email: string | null; titulo: string }[] = [];
  const canalFalso = (canal: Canal): CanalNotificacion => ({
    canal,
    enviar: async (d, m) => {
      enviados.push({ canal, email: d.email, titulo: m.titulo });
      return 'ENVIADO';
    },
  });

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CANALES)
      .useValue([canalFalso('PUSH'), canalFalso('CORREO'), canalFalso('WHATSAPP')])
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    tokens = app.get(TokenAcceso);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  let ana: { id: string; token: string };

  beforeEach(async () => {
    enviados.length = 0;
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, paquete_servicio, bahia, configuracion_taller, outbox, evento_procesado, notificacion CASCADE`;
    const u = await prisma.usuario.create({
      data: {
        email: 'ana@correo.example',
        clientes: { create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() } },
      },
    });
    ana = {
      id: u.id,
      token: `Bearer ${await tokens.firmar({ id: u.id, rol: 'CLIENTE', tallerId })}`,
    };
  });

  const http = () => conTaller(app.getHttpServer());

  async function guardarCelular(): Promise<void> {
    await http()
      .patch('/clientes/yo')
      .set('Authorization', ana.token)
      .send({ telefono: '300 555 0123' })
      .expect(200);
  }

  function webhook(cuerpo: unknown, secreto = SECRETO) {
    const texto = JSON.stringify(cuerpo);
    const firma = `sha256=${createHmac('sha256', secreto).update(texto).digest('hex')}`;
    return http()
      .post('/notificaciones/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', firma)
      .send(texto);
  }

  const mensajeDe = (from: string) => ({
    entry: [{ changes: [{ value: { messages: [{ from, type: 'text' }] } }] }],
  });

  it('un mensaje firmado del cliente abre su ventana de WhatsApp', async () => {
    await guardarCelular();

    const res = await webhook(mensajeDe('573005550123')).expect(200);

    expect(res.body).toEqual({ abiertas: 1 });
    expect((await prisma.cliente.findFirstOrThrow()).ultimoMensajeWhatsappEn).toBeInstanceOf(Date);
  });

  it('rechaza el webhook con firma falsa o sin firma', async () => {
    await guardarCelular();

    await webhook(mensajeDe('573005550123'), 'otro-secreto').expect(403);
    await http()
      .post('/notificaciones/whatsapp/webhook')
      .send(mensajeDe('573005550123'))
      .expect(403);
    expect((await prisma.cliente.findFirstOrThrow()).ultimoMensajeWhatsappEn).toBeNull();
  });

  it('un número desconocido no abre nada', async () => {
    expect((await webhook(mensajeDe('573009999999')).expect(200)).body).toEqual({ abiertas: 0 });
  });

  it('verifica el webhook solo con el token correcto', async () => {
    const q = (token: string) =>
      http()
        .get('/notificaciones/whatsapp/webhook')
        .query({ 'hub.mode': 'subscribe', 'hub.verify_token': token, 'hub.challenge': '12345' });
    expect((await q('verificacion-de-pruebas').expect(200)).text).toBe('12345');
    await q('otro').expect(403);
  });

  it('guarda y borra la suscripción push del celular', async () => {
    const sub = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(20) },
    };

    await http()
      .post('/notificaciones/push/suscripciones')
      .set('Authorization', ana.token)
      .send(sub)
      .expect(204);
    expect(await prisma.suscripcionPush.count({ where: { usuarioId: ana.id } })).toBe(1);
    await http()
      .delete('/notificaciones/push/suscripciones')
      .set('Authorization', ana.token)
      .send({ endpoint: sub.endpoint })
      .expect(204);
    expect(await prisma.suscripcionPush.count()).toBe(0);
  });

  it('rechaza suscripciones push que apuntan a servicios internos', async () => {
    const interna = {
      endpoint: 'http://storage:8333/tallerlab',
      keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(20) },
    };

    await http()
      .post('/notificaciones/push/suscripciones')
      .set('Authorization', ana.token)
      .send(interna)
      .expect(400);
    expect(await prisma.suscripcionPush.count()).toBe(0);
  });

  it('expone los canales disponibles para la app', async () => {
    const res = await http()
      .get('/notificaciones/canales')
      .set('Authorization', ana.token)
      .expect(200);
    expect(res.body).toEqual({ pushClavePublica: null, whatsappNumero: '573001234567' });
  });

  it('una reserva nueva avisa al dueño una sola vez aunque el evento se procese dos veces', async () => {
    const cliente = await prisma.cliente.findFirstOrThrow();
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    const ocurrido = new Date();
    const evento = {
      tallerId,
      id: crypto.randomUUID(),
      tipo: 'agenda.reserva_creada',
      agregadoId: 'r1',
      payload: { motoId: moto.id, inicio: '2030-01-07T15:00:00Z' },
      ocurridoEn: ocurrido,
    };
    await prisma.outbox.create({ data: evento });

    await app.get(OutboxDispatcher).dispatchBatch();
    await prisma.outbox.update({ where: { id: evento.id }, data: { procesadoEn: null } });
    await prisma.eventoProcesado.deleteMany();
    await app.get(OutboxDispatcher).dispatchBatch();

    expect(enviados.map((e) => e.canal).sort()).toEqual(['CORREO', 'PUSH']);
    expect(enviados[0]).toMatchObject({
      email: 'ana@correo.example',
      titulo: 'Reserva confirmada',
    });
    expect(
      await prisma.notificacion.count({ where: { eventoId: evento.id, enviadaEn: { not: null } } }),
    ).toBe(2);
  });
});
