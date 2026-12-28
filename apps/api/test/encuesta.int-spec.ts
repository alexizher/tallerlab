import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { Orden } from '../src/modules/ordenes/domain/orden.js';
import {
  CIERRE_REPOSITORIO,
  type CierreRepositorio,
} from '../src/modules/ordenes/domain/puertos.js';
import { conTaller, crearTallerDePrueba, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Encuesta de entrega (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const enviar = vi.fn<EnviadorCorreo['enviar']>().mockResolvedValue(undefined);

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({ enviar })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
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
  let admin: { id: string; token: string };
  let meca: { id: string; token: string };
  let motoId: string;

  async function usuario(rol: Rol, email: string) {
    const u = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return { id: u.id, token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}` };
  }

  async function orden(estado: 'ENTREGADA' | 'PAGADA') {
    const o = await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado,
        mecanicoId: meca.id,
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        entregadaEn: estado === 'ENTREGADA' ? new Date('2026-01-15T15:00:00Z') : null,
        historial: {
          create: {
            tallerId,
            de: 'LISTA_PARA_ENTREGA',
            a: 'PAGADA',
            en: new Date('2026-01-15T14:00:00Z'),
          },
        },
        pagos: {
          create: {
            tallerId,
            valor: 80000,
            metodo: 'EFECTIVO',
            registradoPor: meca.id,
            registradoEn: new Date('2026-01-15T14:00:00Z'),
          },
        },
        lineas: {
          create: [
            {
              tallerId,
              tipo: 'MANO_OBRA',
              descripcion: 'Mantenimiento',
              cantidad: 1,
              precioUnitario: 80000,
              origen: 'PAQUETE',
            },
          ],
        },
      },
    });
    return o.id;
  }

  beforeEach(async () => {
    enviar.mockClear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, outbox CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    admin = await usuario('ADMIN', 'admin@taller.example');
    meca = await usuario('MECANICO', 'meca@taller.example');
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });
    motoId = (
      await prisma.moto.create({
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
      })
    ).id;
  });

  const http = () => conTaller(app.getHttpServer());
  const responder = (token: string, id: string, cuerpo: object) =>
    http().post(`/ordenes/${id}/encuesta`).set('Authorization', token).send(cuerpo);

  it('el cliente califica una vez y queda en el resumen y el historial', async () => {
    const id = await orden('ENTREGADA');
    const antes = await http().get('/clientes/yo/historial').set('Authorization', ana.token);
    expect(antes.body.ordenes[0].sinCalificar).toBe(true);

    const r = await responder(ana.token, id, { estrellas: 5, comentario: 'Excelente' }).expect(201);
    expect(r.body.encuesta).toEqual({ estrellas: 5, comentario: 'Excelente' });

    await responder(ana.token, id, { estrellas: 1 }).expect(409);
    const despues = await http().get('/clientes/yo/historial').set('Authorization', ana.token);
    expect(despues.body.ordenes[0].sinCalificar).toBe(false);
  });

  it('el comentario es opcional', async () => {
    const id = await orden('ENTREGADA');
    const r = await responder(ana.token, id, { estrellas: 3 }).expect(201);
    expect(r.body.encuesta).toEqual({ estrellas: 3, comentario: null });
  });

  it('avisa una sola vez a administración del taller cuando la calificación es baja', async () => {
    await crearTallerDePrueba(prisma, 'otro-taller-encuestas');
    const baja = await orden('ENTREGADA');
    const alta = await orden('ENTREGADA');
    await responder(ana.token, baja, {
      estrellas: 3,
      comentario: 'Quisiera que me contacten',
    }).expect(201);
    await responder(ana.token, alta, { estrellas: 4 }).expect(201);
    await responder(ana.token, baja, { estrellas: 2 }).expect(409);

    const dispatcher = app.get(OutboxDispatcher);
    await expect(dispatcher.dispatchBatch()).resolves.toBe(1);
    await expect(dispatcher.dispatchBatch()).resolves.toBe(0);
    expect(enviar).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        para: 'admin@taller.example',
        asunto: 'Una calificación necesita seguimiento',
        texto: expect.stringContaining(`/taller/ordenes/${baja}`),
      }),
    );
  });

  it('no se califica antes de entregar, ni la orden de otro, ni fuera de 1 a 5', async () => {
    const pagada = await orden('PAGADA');
    await responder(ana.token, pagada, { estrellas: 5 }).expect(409);

    const entregada = await orden('ENTREGADA');
    const otro = await usuario('CLIENTE', 'otro@correo.example');
    await responder(otro.token, entregada, { estrellas: 5 }).expect(403);
    await responder(admin.token, entregada, { estrellas: 5 }).expect(403);
    await responder(ana.token, entregada, { estrellas: 6 }).expect(400);
  });

  describe('enlace que llega al entregar', () => {
    const OTRO = 'otro-taller-encuestas';
    const RUTA = /\/calificar\/([A-Za-z0-9_-]{32})/g;

    /** Entrega una orden pagada como lo hace el mostrador y despacha sus avisos. */
    async function entregar(): Promise<string> {
      const id = await orden('PAGADA');
      const entidad = Orden.desde(id, {
        motoId,
        estado: 'PAGADA',
        version: 0,
        mecanicoId: meca.id,
      });
      expect(entidad.entregar(admin.id).ok).toBe(true);
      await ContextoTaller.ejecutar(tallerId, () =>
        app
          .get<CierreRepositorio>(CIERRE_REPOSITORIO)
          .guardarEntrega(entidad, 'firma', new Date('2030-01-01'), admin.id),
      );
      const dispatcher = app.get(OutboxDispatcher);
      while ((await dispatcher.dispatchBatch()) > 0);
      return id;
    }

    const enlaces = () =>
      enviar.mock.calls.flatMap(([correo]) =>
        [...correo.texto.matchAll(RUTA)].map((m) => ({ para: correo.para, token: m[1]! })),
      );

    async function entregarConEnlace() {
      const id = await entregar();
      const [enlace] = enlaces();
      if (!enlace) throw new Error('No llegó el enlace para calificar');
      return { id, token: enlace.token };
    }

    it('manda un solo enlace al cliente, vence a los 30 días y la base no guarda el token', async () => {
      const antes = Date.now();
      const { id, token } = await entregarConEnlace();

      expect(enlaces()).toEqual([{ para: 'ana@correo.example', token }]);
      const fila = await prisma.enlaceEncuesta.findUniqueOrThrow({ where: { ordenId: id } });
      const dias = (fila.venceEn.getTime() - antes) / 86_400_000;
      expect(dias).toBeGreaterThanOrEqual(30);
      expect(dias).toBeLessThan(30.01);
      expect(JSON.stringify(fila)).not.toContain(token);
    });

    it('sirve una sola vez, sin sesión, y la respuesta queda en la orden', async () => {
      await prisma.configuracionTaller.upsert({
        where: { tallerId },
        create: { tallerId, nombre: 'Taller', resenaUrl: 'https://g.page/r/taller/review' },
        update: { resenaUrl: 'https://g.page/r/taller/review' },
      });
      const { id, token } = await entregarConEnlace();
      const vista = await http().get(`/publico/encuestas/${token}`).expect(200);
      expect(vista.body).toEqual({ vehiculo: 'Kuntur KMAX' });

      const r = await http()
        .post(`/publico/encuestas/${token}`)
        .send({ estrellas: 2, comentario: 'Se demoró' })
        .expect(201);
      // La invitación a reseñar es la misma para cualquier calificación.
      expect(r.body).toEqual({ resenaUrl: 'https://g.page/r/taller/review' });
      expect(await prisma.encuestaOrden.findUnique({ where: { ordenId: id } })).toMatchObject({
        estrellas: 2,
        comentario: 'Se demoró',
      });

      await http().post(`/publico/encuestas/${token}`).send({ estrellas: 5 }).expect(404);
      await http().get(`/publico/encuestas/${token}`).expect(404);
      await responder(ana.token, id, { estrellas: 5 }).expect(409);
    });

    it('dos respuestas simultáneas guardan una', async () => {
      const { token } = await entregarConEnlace();
      const respuestas = await Promise.all(
        [1, 5].map((estrellas) => http().post(`/publico/encuestas/${token}`).send({ estrellas })),
      );
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 404]);
      expect(await prisma.encuestaOrden.count()).toBe(1);
    });

    it('una calificación baja por el enlace avisa a administración', async () => {
      const { id, token } = await entregarConEnlace();
      enviar.mockClear();
      await http().post(`/publico/encuestas/${token}`).send({ estrellas: 1 }).expect(201);
      await app.get(OutboxDispatcher).dispatchBatch();
      expect(enviar).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          para: 'admin@taller.example',
          texto: expect.stringContaining(`/taller/ordenes/${id}`),
        }),
      );
    });

    it('si el cliente ya calificó con su cuenta, el enlace deja de servir', async () => {
      const { id, token } = await entregarConEnlace();
      await responder(ana.token, id, { estrellas: 4 }).expect(201);
      await http().get(`/publico/encuestas/${token}`).expect(404);
      await http().post(`/publico/encuestas/${token}`).send({ estrellas: 5 }).expect(404);
    });

    it('vencido, inventado o en otro taller no existe', async () => {
      await crearTallerDePrueba(prisma, OTRO);
      const { id, token } = await entregarConEnlace();
      await conTaller(app.getHttpServer(), OTRO).get(`/publico/encuestas/${token}`).expect(404);
      await conTaller(app.getHttpServer(), OTRO)
        .post(`/publico/encuestas/${token}`)
        .send({ estrellas: 5 })
        .expect(404);
      await http().get('/publico/encuestas/corto').expect(404);
      await http()
        .get(`/publico/encuestas/${'x'.repeat(32)}`)
        .expect(404);
      await http().post(`/publico/encuestas/${token}`).send({ estrellas: 6 }).expect(400);

      await prisma.enlaceEncuesta.update({
        where: { ordenId: id },
        data: { venceEn: new Date(Date.now() - 1000) },
      });
      await http().get(`/publico/encuestas/${token}`).expect(404);
      await http().post(`/publico/encuestas/${token}`).send({ estrellas: 5 }).expect(404);
      expect(await prisma.encuestaOrden.count()).toBe(0);
    });
  });

  describe('resumen de calificaciones', () => {
    const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    const consultar = (token: string, desde = hoy(), hasta = hoy()) =>
      http().get(`/calificaciones?desde=${desde}&hasta=${hasta}`).set('Authorization', token);

    it('da el promedio general, por mecánico y los comentarios del taller', async () => {
      const primera = await orden('ENTREGADA');
      const segunda = await orden('ENTREGADA');
      const sinMecanico = await orden('ENTREGADA');
      await prisma.orden.update({ where: { id: sinMecanico }, data: { mecanicoId: null } });
      await responder(ana.token, primera, { estrellas: 5, comentario: 'Excelente' }).expect(201);
      await responder(ana.token, segunda, { estrellas: 4 }).expect(201);
      await responder(ana.token, sinMecanico, { estrellas: 1, comentario: 'Lento' }).expect(201);

      const r = await consultar(admin.token).expect(200);
      expect(r.body).toMatchObject({
        promedio: 3.3,
        encuestas: 3,
        porMecanico: [
          { mecanico: 'meca@taller.example', promedio: 4.5, encuestas: 2 },
          { mecanico: null, promedio: 1, encuestas: 1 },
        ],
      });
      expect(r.body.comentarios).toEqual([
        expect.objectContaining({
          ordenId: sinMecanico,
          placa: 'ABC12D',
          mecanico: null,
          estrellas: 1,
          comentario: 'Lento',
        }),
        expect.objectContaining({ ordenId: primera, estrellas: 5, comentario: 'Excelente' }),
      ]);
    });

    it('sin respuestas en el rango el promedio es null', async () => {
      await responder(ana.token, await orden('ENTREGADA'), { estrellas: 5 }).expect(201);
      const r = await consultar(admin.token, '2026-01-01', '2026-01-02').expect(200);
      expect(r.body).toEqual({ promedio: null, encuestas: 0, porMecanico: [], comentarios: [] });
    });

    it('solo lo ve administración y no mezcla talleres', async () => {
      await responder(ana.token, await orden('ENTREGADA'), { estrellas: 5 }).expect(201);
      await consultar(meca.token).expect(403);
      await consultar(ana.token).expect(403);
      const otro = await crearTallerDePrueba(prisma, 'otro-taller-encuestas');
      const r = await conTaller(app.getHttpServer(), otro.slug)
        .get(`/calificaciones?desde=${hoy()}&hasta=${hoy()}`)
        .set('Authorization', otro.admin.token)
        .expect(200);
      expect(r.body.encuestas).toBe(0);
    });
  });

  it('ingresos muestra el promedio por mecánico', async () => {
    await responder(ana.token, await orden('ENTREGADA'), { estrellas: 5 }).expect(201);
    await responder(ana.token, await orden('ENTREGADA'), { estrellas: 4 }).expect(201);
    await orden('ENTREGADA');

    const r = await http()
      .get('/ingresos?desde=2026-01-01&hasta=2026-01-31')
      .set('Authorization', admin.token)
      .expect(200);
    expect(r.body.porMecanico).toEqual([
      expect.objectContaining({
        nombre: 'meca@taller.example',
        ordenes: 3,
        calificacion: 4.5,
        encuestas: 2,
      }),
    ]);
  });
});
