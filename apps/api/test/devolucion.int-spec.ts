import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  conTaller,
  crearTallerDePrueba,
  numeroOrden,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

describe('Devolución del saldo a favor (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let ordenId: string;
  const enA = () => conTaller(app.getHttpServer(), 'taller-a');
  const enB = () => conTaller(app.getHttpServer(), 'taller-b');

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, repuesto, orden, pago, auditoria, outbox CASCADE`;
    a = await crearTallerDePrueba(prisma, 'taller-a');
    b = await crearTallerDePrueba(prisma, 'taller-b');
    ordenId = await ordenConAFavor(a);
  });

  /** Orden PAGADA de 80.000 con 100.000 de abono: quedan 20.000 a favor. */
  async function ordenConAFavor(taller: TallerDePrueba): Promise<string> {
    const moto = await prisma.moto.create({
      data: {
        tallerId: taller.tallerId,
        clienteId: taller.cliente.clienteId,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId: taller.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'PAGADA',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        total: 80000,
        historial: { create: { tallerId: taller.tallerId, de: 'LISTA_PARA_ENTREGA', a: 'PAGADA' } },
        pagos: {
          create: {
            tallerId: taller.tallerId,
            valor: 100000,
            metodo: 'EFECTIVO',
            tipo: 'ABONO_RECEPCION',
            registradoPor: taller.recepcion.id,
          },
        },
      },
    });
    return orden.id;
  }

  const devolver = (
    cuerpo: Record<string, unknown>,
    token = a.recepcion.token,
    servidor: typeof enA = enA,
    id = ordenId,
  ) => servidor().post(`/ordenes/${id}/devolucion`).set('Authorization', token).send(cuerpo);

  const pagosDe = () =>
    enA().get(`/ordenes/${ordenId}/pagos`).set('Authorization', a.recepcion.token).expect(200);

  it('devolver todo deja el saldo a favor en cero y lo muestra el resumen de pagos', async () => {
    const { body } = await devolver({
      valor: 20000,
      metodo: 'EFECTIVO',
      nota: 'En mostrador',
    }).expect(201);

    expect(body).toMatchObject({ total: 80000, pagado: 80000, saldo: 0, aFavor: 0 });
    expect(body.pagos).toHaveLength(2);
    expect(body.pagos[1]).toMatchObject({
      tipo: 'DEVOLUCION',
      metodo: 'EFECTIVO',
      valor: 20000,
      concepto: 'Devolución al cliente',
    });
    expect((await pagosDe()).body.aFavor).toBe(0);
  });

  it('al cancelar la orden, todo el anticipo queda a favor y se puede devolver', async () => {
    await prisma.orden.update({ where: { id: ordenId }, data: { estado: 'CANCELADA' } });

    expect((await pagosDe()).body).toMatchObject({ total: 0, saldo: 0, aFavor: 100000 });
    await devolver({ valor: 100000.01, metodo: 'EFECTIVO' }).expect(409);
    const { body } = await devolver({ valor: 100000, metodo: 'EFECTIVO' }).expect(201);

    expect(body).toMatchObject({ pagado: 0, aFavor: 0 });
    await devolver({ valor: 1, metodo: 'EFECTIVO' }).expect(409);
  });

  it('una devolución parcial deja el resto a favor', async () => {
    const { body } = await devolver({ valor: 5000, metodo: 'BREB' }).expect(201);

    expect(body.aFavor).toBe(15000);
  });

  it('deja auditoría con quién, cuánto, el medio y la nota', async () => {
    await devolver({ valor: 20000, metodo: 'OTRO', nota: 'Billetera del cliente' }).expect(201);

    const auditoria = await prisma.auditoria.findFirstOrThrow({
      where: { accion: 'DEVOLUCION_REGISTRADA' },
    });
    expect(auditoria).toMatchObject({
      usuarioId: a.recepcion.id,
      entidad: 'orden',
      entidadId: ordenId,
      datos: { valor: 20000, metodo: 'OTRO', nota: 'Billetera del cliente' },
    });
  });

  it('el admin también puede devolver', async () => {
    await devolver({ valor: 1000, metodo: 'EFECTIVO' }, a.admin.token).expect(201);
  });

  it('no deja devolver más de lo que hay a favor', async () => {
    await devolver({ valor: 20000.01, metodo: 'EFECTIVO' }).expect(409);

    expect((await pagosDe()).body.aFavor).toBe(20000);
  });

  it('sin saldo a favor no hay nada que devolver', async () => {
    await devolver({ valor: 20000, metodo: 'EFECTIVO' }).expect(201);

    await devolver({ valor: 1, metodo: 'EFECTIVO' }).expect(409);
  });

  it('rechaza valor cero, negativo, método de tarjeta y nota larga', async () => {
    await devolver({ valor: 0, metodo: 'EFECTIVO' }).expect(400);
    await devolver({ valor: -5, metodo: 'EFECTIVO' }).expect(400);
    await devolver({ valor: 1000, metodo: 'TARJETA' }).expect(400);
    await devolver({ valor: 1000, metodo: 'EFECTIVO', nota: 'x'.repeat(201) }).expect(400);
    expect(await prisma.pago.count({ where: { tipo: 'DEVOLUCION' } })).toBe(0);
  });

  it('dos devoluciones simultáneas no pasan de lo que hay a favor', async () => {
    const respuestas = await Promise.all([
      devolver({ valor: 15000, metodo: 'EFECTIVO' }),
      devolver({ valor: 15000, metodo: 'BREB' }),
    ]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    const devuelto = await prisma.pago.aggregate({
      where: { ordenId, tipo: 'DEVOLUCION' },
      _sum: { valor: true },
    });
    expect(Number(devuelto._sum.valor)).toBe(15000);
    expect((await pagosDe()).body.aFavor).toBe(5000);
  });

  it('dos devoluciones simultáneas que caben juntas se registran las dos', async () => {
    const respuestas = await Promise.all([
      devolver({ valor: 10000, metodo: 'EFECTIVO' }),
      devolver({ valor: 10000, metodo: 'BREB' }),
    ]);

    expect(respuestas.map((r) => r.status)).toEqual([201, 201]);
    expect((await pagosDe()).body.aFavor).toBe(0);
  });

  it('mecánico y cliente no pueden devolver', async () => {
    await devolver({ valor: 1000, metodo: 'EFECTIVO' }, a.mecanico.token).expect(403);
    await devolver({ valor: 1000, metodo: 'EFECTIVO' }, a.cliente.token).expect(403);
  });

  it('personal de otro taller no puede devolver una orden ajena', async () => {
    // Con el token y el subdominio de B la orden de A no existe.
    await devolver({ valor: 1000, metodo: 'EFECTIVO' }, b.recepcion.token, enB).expect(404);
    // Con el subdominio de A, el token de B no vale.
    await devolver({ valor: 1000, metodo: 'EFECTIVO' }, b.recepcion.token, enA).expect(401);
    expect(await prisma.pago.count({ where: { tipo: 'DEVOLUCION' } })).toBe(0);
  });

  describe('caja y pendientes', () => {
    const rango = () => {
      const hoy = new Date().toISOString().slice(0, 10);
      const ayer = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      return `/ingresos?desde=${ayer}&hasta=${hoy}`;
    };

    it('los ingresos del día restan la devolución', async () => {
      await devolver({ valor: 20000, metodo: 'EFECTIVO' }).expect(201);

      const { body } = await enA().get(rango()).set('Authorization', a.admin.token).expect(200);

      expect(body.caja.total).toBe(80000);
      expect(body.caja.porMedio).toEqual([{ metodo: 'EFECTIVO', total: 80000 }]);
      expect(body.caja.movimientos).toMatchObject([
        { concepto: 'Anticipo en recepción', valor: 100000 },
        { concepto: 'Devolución al cliente', valor: -20000, registradoPor: expect.any(String) },
      ]);
    });

    it('la devolución sale en el recibo y en el historial del cliente con signo negativo', async () => {
      await devolver({ valor: 20000, metodo: 'EFECTIVO' }).expect(201);

      const historial = await enA()
        .get('/clientes/yo/historial')
        .set('Authorization', a.cliente.token)
        .expect(200);

      expect(historial.body.ordenes[0].pagos.map((p: { valor: number }) => p.valor).sort()).toEqual(
        [-20000, 100000],
      );
    });
  });
});
