import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import type { Rol } from '@tallerlab/contracts';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  type Canal,
  CANALES,
  type CanalNotificacion,
} from '../src/modules/notificaciones/domain/puertos.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';

const ENLACE = 'enlaceDePruebaDeLaMotoDeAna_1234';
const OTRO_ENLACE = 'enlaceDeLaMotoDeBetoParaProbar_1';
const CLAVE_REVISADA = 'ordenes/o/propuestas/p/comprobante-revisado.pdf';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

describe('Anticipo de la propuesta (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const almacen = new AlmacenEnMemoria();
  const enviados: { canal: Canal; email: string | null; titulo: string; cuerpo: string }[] = [];
  const canalFalso = (canal: Canal): CanalNotificacion => ({
    canal,
    enviar: async (d, m) => {
      enviados.push({ canal, email: d.email, titulo: m.titulo, cuerpo: m.cuerpo });
      return 'ENVIADO';
    },
  });

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ALMACEN)
      .useValue(almacen)
      .overrideProvider(CANALES)
      .useValue([canalFalso('PUSH'), canalFalso('CORREO')])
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

  let ordenId: string;
  let propuestaId: string;
  let ana: { id: string; token: string };
  let meca: { id: string; token: string };
  let recepcion: { id: string; token: string };
  let admin: { id: string; token: string };
  let pastillas: string;

  async function usuario(rol: Rol, email: string) {
    const u = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: email, aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return { id: u.id, token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}` };
  }

  beforeEach(async () => {
    almacen.archivos.clear();
    enviados.length = 0;
    // Subir comprobantes tiene un cupo de 5 por minuto: cada prueba empieza con el cupo lleno.
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox, evento_procesado, notificacion CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    const beto = await usuario('CLIENTE', 'beto@correo.example');
    meca = await usuario('MECANICO', 'meca@taller.example');
    recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    admin = await usuario('ADMIN', 'admin@taller.example');
    pastillas = (
      await prisma.repuesto.create({
        data: { tallerId, sku: 'PF', nombre: 'Pastillas', precioVenta: 25000, stock: 10 },
      })
    ).id;
    const moto = (usuarioId: string, placa: string, enlaceToken: string) =>
      prisma.cliente.findFirstOrThrow({ where: { usuarioId } }).then((cliente) =>
        prisma.moto.create({
          data: {
            tallerId,
            clienteId: cliente.id,
            placa,
            marca: 'Kuntur',
            modelo: 'KMAX',
            anio: 2023,
            cilindraje: 155,
            kmActual: 1,
            kmActualEn: new Date(),
            ...enlaceDePrueba(enlaceToken),
          },
        }),
      );
    const motoAna = await moto(ana.id, 'ABC12D', ENLACE);
    await moto(beto.id, 'XYZ98K', OTRO_ENLACE);
    // La orden espera la aprobación del cliente, que ya aprobó y debe pagar el anticipo.
    ordenId = (
      await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: motoAna.id,
          estado: 'ESPERANDO_APROBACION',
          mecanicoId: meca.id,
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 80000,
          lineas: {
            create: [
              {
                tallerId,
                tipo: 'MANO_OBRA',
                descripcion: 'General',
                cantidad: 1,
                precioUnitario: 80000,
                origen: 'PAQUETE',
              },
            ],
          },
          historial: { create: { tallerId, de: null, a: 'ESPERANDO_APROBACION' } },
        },
      })
    ).id;
    propuestaId = (
      await prisma.propuestaRepuesto.create({
        data: {
          tallerId,
          ordenId,
          repuestoId: pastillas,
          descripcion: 'Pastillas de freno',
          cantidad: 2,
          precioUnitario: 25000,
          motivo: 'Gastadas bajo el mínimo',
          estado: 'ESPERANDO_PAGO',
          requierePagoAnticipado: true,
          resueltaPor: ana.id,
          resueltaEn: new Date(),
        },
      })
    ).id;
  });

  const http = () => conTaller(app.getHttpServer());
  const subir = (token = ENLACE, id = propuestaId) =>
    http()
      .put(`/publico/motos/${token}/propuestas/${id}/comprobante`)
      .attach('comprobante', PDF, { filename: 'c.pdf', contentType: 'application/pdf' });
  const subirComoDueno = (token: string, id = propuestaId) =>
    http()
      .put(`/propuestas/${id}/comprobante`)
      .set('Authorization', token)
      .attach('comprobante', PDF, { filename: 'c.pdf', contentType: 'application/pdf' });
  const confirmar = (
    token = recepcion.token,
    id = propuestaId,
    comprobanteKey: string = CLAVE_REVISADA,
  ) =>
    http()
      .post(`/propuestas/${id}/anticipo/confirmar`)
      .set('Authorization', token)
      .send({ metodo: 'BREB', comprobanteKey });
  const rechazar = (
    token = recepcion.token,
    id = propuestaId,
    comprobanteKey: string = CLAVE_REVISADA,
  ) =>
    http()
      .post(`/propuestas/${id}/anticipo/rechazar-comprobante`)
      .set('Authorization', token)
      .send({ comprobanteKey });
  const conComprobante = () =>
    prisma.propuestaRepuesto.update({
      where: { id: propuestaId },
      data: { comprobanteKey: CLAVE_REVISADA },
    });
  const propuesta = () =>
    prisma.propuestaRepuesto.findUniqueOrThrow({ where: { id: propuestaId } });
  const orden = () => prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });

  it('el dueño sube el comprobante y mostrador recibe aviso', async () => {
    await subir().expect(204);

    const clave = (await propuesta()).comprobanteKey ?? '';
    expect(clave).toMatch(
      new RegExp(`^ordenes/${ordenId}/propuestas/${propuestaId}/comprobante-[0-9a-f-]{36}\\.pdf$`),
    );
    expect(almacen.archivos.get(clave)?.contentType).toBe('application/pdf');

    await app.get(OutboxDispatcher).dispatchBatch();
    const correos = enviados.filter((e) => e.canal === 'CORREO');
    expect(correos.map((e) => e.email).sort()).toEqual([
      'admin@taller.example',
      'recepcion@taller.example',
    ]);
    expect(correos[0]).toMatchObject({ titulo: 'Llegó un comprobante de anticipo' });
    expect(correos[0]?.cuerpo).toContain('ABC12D');
  });

  it('cada subida guarda el comprobante en una clave distinta', async () => {
    await subir().expect(204);
    const primera = (await propuesta()).comprobanteKey;
    await subir().expect(204);
    const segunda = (await propuesta()).comprobanteKey;
    expect(segunda).not.toBe(primera);
    // La clave es nueva en cada subida; el archivo anterior se borra (ver la prueba de reemplazo).
    expect(almacen.archivos.has(segunda ?? '')).toBe(true);
  });

  it('confirmar con un comprobante que ya cambió falla y no crea pago', async () => {
    await subir().expect(204);
    const revisada = (await propuesta()).comprobanteKey ?? '';
    const ver = await http()
      .get(`/propuestas/${propuestaId}/comprobante`)
      .set('Authorization', recepcion.token)
      .expect(200);
    expect(ver.headers['x-comprobante-key']).toBe(revisada);
    await subir().expect(204);

    const r = await confirmar(recepcion.token, propuestaId, revisada).expect(409);
    expect(r.body.message).toContain('El comprobante cambió');
    expect(await prisma.pago.count()).toBe(0);
    expect((await propuesta()).estado).toBe('ESPERANDO_PAGO');
    await confirmar(recepcion.token, propuestaId, (await propuesta()).comprobanteKey ?? '').expect(
      204,
    );
    expect(await prisma.pago.count()).toBe(1);
  });

  it('el dueño con cuenta sube el comprobante', async () => {
    await subirComoDueno(ana.token).expect(204);
    const clave = (await propuesta()).comprobanteKey ?? '';
    expect(clave).toMatch(
      new RegExp(`^ordenes/${ordenId}/propuestas/${propuestaId}/comprobante-[0-9a-f-]{36}\\.pdf$`),
    );
    expect(almacen.archivos.has(clave)).toBe(true);
    await app.get(OutboxDispatcher).dispatchBatch();
    expect(enviados.some((e) => e.titulo === 'Llegó un comprobante de anticipo')).toBe(true);
  });

  it('otro cliente no puede subir el comprobante', async () => {
    const otro = await usuario('CLIENTE', 'otro@correo.example');
    await subirComoDueno(otro.token).expect(404);
    // El personal no sube comprobantes por esta ruta: el rol de cliente es obligatorio.
    await subirComoDueno(recepcion.token).expect(403);
    await subirComoDueno(meca.token).expect(403);
    expect((await propuesta()).comprobanteKey).toBeNull();
    expect(almacen.archivos.size).toBe(0);
  });

  it('reemplazar el comprobante borra el anterior', async () => {
    await subir().expect(204);
    const primera = (await propuesta()).comprobanteKey ?? '';
    await subir().expect(204);
    const segunda = (await propuesta()).comprobanteKey ?? '';
    expect(segunda).not.toBe(primera);
    expect(almacen.archivos.has(primera)).toBe(false);
    expect(almacen.archivos.has(segunda)).toBe(true);
    expect(almacen.archivos.size).toBe(1);
  });

  it('si borrar el anterior falla, la subida igual responde bien', async () => {
    await subir().expect(204);
    const primera = (await propuesta()).comprobanteKey ?? '';
    const borrar = vi.spyOn(almacen, 'borrar').mockRejectedValueOnce(new Error('sin red'));
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await subir().expect(204);
    borrar.mockRestore();
    expect(aviso).toHaveBeenCalled();
    aviso.mockRestore();
    expect(almacen.archivos.has(primera)).toBe(true);
    expect((await propuesta()).comprobanteKey).not.toBe(primera);
  });

  it('una subida que llega tarde no deja el archivo huérfano', async () => {
    await prisma.propuestaRepuesto.update({
      where: { id: propuestaId },
      data: { estado: 'PENDIENTE' },
    });
    await subir().expect(409);
    expect(almacen.archivos.size).toBe(0);
  });

  it('el enlace de otra moto no puede subir comprobante', async () => {
    await subir(OTRO_ENLACE).expect(404);
    await subir('enlaceQueNoExisteEnLaBaseDeDato_').expect(404);
    expect((await propuesta()).comprobanteKey).toBeNull();
    expect(almacen.archivos.size).toBe(0);
  });

  it('no se sube comprobante si la propuesta no espera pago', async () => {
    await prisma.propuestaRepuesto.update({
      where: { id: propuestaId },
      data: { estado: 'PENDIENTE' },
    });
    await subir().expect(409);
  });

  it('el mecánico y el cliente no pueden confirmar, rechazar, cancelar ni ver el comprobante', async () => {
    await conComprobante();
    for (const token of [meca.token, ana.token]) {
      await confirmar(token).expect(403);
      await rechazar(token).expect(403);
      await http()
        .post(`/propuestas/${propuestaId}/anticipo/cancelar`)
        .set('Authorization', token)
        .expect(403);
      await http()
        .get(`/propuestas/${propuestaId}/comprobante`)
        .set('Authorization', token)
        .expect(403);
    }
    expect((await propuesta()).estado).toBe('ESPERANDO_PAGO');
  });

  it('el mecánico no puede confirmar', async () => {
    await conComprobante();
    await confirmar(meca.token).expect(403);
  });

  it('mostrador ve el comprobante que subió el dueño', async () => {
    await subir().expect(204);
    const r = await http()
      .get(`/propuestas/${propuestaId}/comprobante`)
      .set('Authorization', recepcion.token)
      .expect(200);
    expect(r.headers['content-type']).toMatch(/pdf/);
  });

  it('confirmar sin comprobante responde 409 y no crea pago', async () => {
    await confirmar().expect(409);
    expect(await prisma.pago.count()).toBe(0);
    expect((await propuesta()).estado).toBe('ESPERANDO_PAGO');
  });

  it('confirmar con un medio distinto de Bre-B responde 400 y no crea pago', async () => {
    await conComprobante();
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/confirmar`)
      .set('Authorization', recepcion.token)
      .send({ metodo: 'EFECTIVO', comprobanteKey: CLAVE_REVISADA })
      .expect(400);
    expect(await prisma.pago.count()).toBe(0);
  });

  it('confirmar guarda la referencia de la transferencia', async () => {
    await conComprobante();
    await conTaller(app.getHttpServer())
      .post(`/propuestas/${propuestaId}/anticipo/confirmar`)
      .set('Authorization', admin.token)
      .send({ metodo: 'BREB', comprobanteKey: CLAVE_REVISADA, referencia: 'REF-7788' })
      .expect(204);

    expect((await prisma.pago.findFirstOrThrow()).referencia).toBe('REF-7788');
  });

  it('confirmar crea un pago de anticipo y aprueba la propuesta', async () => {
    await conComprobante();
    await confirmar(admin.token).expect(204);

    expect(await propuesta()).toMatchObject({ estado: 'APROBADA' });
    const pagos = await prisma.pago.findMany();
    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({
      tipo: 'ANTICIPO_PROPUESTA',
      metodo: 'BREB',
      propuestaId,
      ordenId,
      registradoPor: admin.id,
    });
    expect(Number(pagos[0]?.valor)).toBe(50000);
    expect(pagos[0]?.comprobanteKey).toBe(CLAVE_REVISADA);

    const lineas = await prisma.lineaOrden.findMany({ where: { ordenId, origen: 'ADICIONAL' } });
    expect(lineas).toHaveLength(1);
    expect(Number((await orden()).total)).toBe(130000);
    // No queda nada por decidir y hay stock: la orden sigue a reparación.
    expect((await orden()).estado).toBe('EN_REPARACION');
    const eventos = await prisma.outbox.findMany({ where: { tipo: 'ordenes.repuesto_aprobado' } });
    expect(eventos).toHaveLength(1);
    await confirmar().expect(409);
    expect(await prisma.pago.count()).toBe(1);
  });

  it('el resumen de pagos trae el concepto del anticipo con la descripción', async () => {
    await conComprobante();
    await confirmar().expect(204);
    const res = await http()
      .get(`/ordenes/${ordenId}/pagos`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(res.body.pagos).toEqual([
      expect.objectContaining({
        tipo: 'ANTICIPO_PROPUESTA',
        concepto: 'Anticipo de repuesto: Pastillas de freno',
      }),
    ]);
  });

  it('dos confirmaciones simultáneas crean un solo pago', async () => {
    await conComprobante();
    const respuestas = await Promise.all([confirmar(), confirmar(admin.token)]);
    expect(respuestas.map((r) => r.status).sort()).toEqual([204, 409]);
    expect(await prisma.pago.count()).toBe(1);
    expect(await prisma.lineaOrden.count({ where: { ordenId, origen: 'ADICIONAL' } })).toBe(1);
    expect(Number((await orden()).total)).toBe(130000);
  });

  it('rechazar el comprobante lo borra y la propuesta sigue esperando pago', async () => {
    await subir().expect(204);
    await rechazar(recepcion.token, propuestaId, (await propuesta()).comprobanteKey ?? '').expect(
      204,
    );

    expect(await propuesta()).toMatchObject({ estado: 'ESPERANDO_PAGO', comprobanteKey: null });
    await confirmar().expect(409);

    await app.get(OutboxDispatcher).dispatchBatch();
    const aviso = enviados.find((e) => e.email === 'ana@correo.example');
    expect(aviso?.titulo).toBe('No pudimos validar tu comprobante');
  });

  it('rechazar el comprobante lo borra', async () => {
    await subir().expect(204);
    const clave = (await propuesta()).comprobanteKey ?? '';
    expect(almacen.archivos.has(clave)).toBe(true);
    await rechazar(recepcion.token, propuestaId, clave).expect(204);
    expect(almacen.archivos.has(clave)).toBe(false);
  });

  it('rechazar no borra un comprobante que ya respalda un pago', async () => {
    await subir().expect(204);
    const clave = (await propuesta()).comprobanteKey ?? '';
    await prisma.pago.create({
      data: {
        tallerId,
        ordenId,
        tipo: 'ANTICIPO_PROPUESTA',
        propuestaId,
        valor: 50000,
        metodo: 'BREB',
        comprobanteKey: clave,
        registradoPor: admin.id,
      },
    });
    await rechazar(recepcion.token, propuestaId, clave).expect(204);
    expect(almacen.archivos.has(clave)).toBe(true);
  });

  it('rechazar un comprobante que ya cambió falla y no lo borra', async () => {
    await subir().expect(204);
    const revisada = (await propuesta()).comprobanteKey ?? '';
    await subir().expect(204);
    const nueva = (await propuesta()).comprobanteKey ?? '';

    const r = await rechazar(recepcion.token, propuestaId, revisada).expect(409);
    expect(r.body.message).toBe('El comprobante cambió, revísalo de nuevo');
    expect((await propuesta()).comprobanteKey).toBe(nueva);
    expect(almacen.archivos.has(nueva)).toBe(true);
  });

  it('rechazar sin indicar el comprobante responde 400', async () => {
    await subir().expect(204);
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/rechazar-comprobante`)
      .set('Authorization', recepcion.token)
      .expect(400);
    expect((await propuesta()).comprobanteKey).not.toBeNull();
  });

  it('confirmar no borra el comprobante del pago', async () => {
    await subir().expect(204);
    const clave = (await propuesta()).comprobanteKey ?? '';
    await confirmar(recepcion.token, propuestaId, clave).expect(204);
    expect(almacen.archivos.has(clave)).toBe(true);
    expect((await prisma.pago.findFirstOrThrow()).comprobanteKey).toBe(clave);
  });

  it('rechazar un comprobante que no existe responde 409', async () => {
    await rechazar().expect(409);
  });

  it('cancelar la deja rechazada y la orden sigue si no quedan pendientes', async () => {
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/cancelar`)
      .set('Authorization', recepcion.token)
      .expect(204);

    expect(await propuesta()).toMatchObject({ estado: 'RECHAZADA', resueltaPor: recepcion.id });
    expect(await prisma.pago.count()).toBe(0);
    expect(await prisma.lineaOrden.count({ where: { ordenId, origen: 'ADICIONAL' } })).toBe(0);
    expect((await orden()).estado).toBe('EN_REPARACION');
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/cancelar`)
      .set('Authorization', recepcion.token)
      .expect(409);
  });

  it('cancelar borra el comprobante pendiente', async () => {
    await subir().expect(204);
    const clave = (await propuesta()).comprobanteKey ?? '';
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/cancelar`)
      .set('Authorization', recepcion.token)
      .expect(204);
    expect(almacen.archivos.has(clave)).toBe(false);
  });

  it('cancelar avisa al dueño que el taller canceló el repuesto', async () => {
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/cancelar`)
      .set('Authorization', recepcion.token)
      .expect(204);
    await app.get(OutboxDispatcher).dispatchBatch();
    const aviso = enviados.find((e) => e.email === 'ana@correo.example');
    expect(aviso?.cuerpo).toBe(
      'El taller canceló el repuesto Pastillas de freno porque no se recibió el pago.',
    );
  });

  it('cancelar con otra propuesta pendiente deja la orden esperando', async () => {
    await prisma.propuestaRepuesto.create({
      data: {
        tallerId,
        ordenId,
        descripcion: 'Aceite',
        cantidad: 1,
        precioUnitario: 30000,
        motivo: 'Cambio de aceite',
      },
    });
    await http()
      .post(`/propuestas/${propuestaId}/anticipo/cancelar`)
      .set('Authorization', recepcion.token)
      .expect(204);
    expect((await orden()).estado).toBe('ESPERANDO_APROBACION');
  });
});
