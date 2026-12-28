import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, tallerId, numeroOrden } from './apoyo/taller-de-prueba.js';

describe('Ingresos (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let admin: string;
  let recepcion: string;
  const http = () => conTaller(app.getHttpServer());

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
    await prisma.$executeRaw`TRUNCATE usuario, repuesto, paquete_servicio, bahia, outbox, auditoria CASCADE`;
    const tokens = app.get(TokenAcceso);
    const a = await prisma.usuario.create({
      data: { email: 'a@t.example', membresias: { create: { tallerId, rol: 'ADMIN' } } },
    });
    const r = await prisma.usuario.create({
      data: { email: 'r@t.example', membresias: { create: { tallerId, rol: 'RECEPCION' } } },
    });
    const m = await prisma.usuario.create({
      data: {
        email: 'm@t.example',
        nombre: 'Marta Mecánica',
        membresias: { create: { tallerId, rol: 'MECANICO' } },
      },
    });
    admin = `Bearer ${await tokens.firmar({ id: a.id, rol: 'ADMIN', tallerId })}`;
    recepcion = `Bearer ${await tokens.firmar({ id: r.id, rol: 'RECEPCION', tallerId })}`;

    const cu = await prisma.usuario.create({ data: { email: 'c@t.example' } });
    const cliente = await prisma.cliente.create({
      data: { tallerId, usuarioId: cu.id, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() },
    });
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
    const repuesto = await prisma.repuesto.create({
      data: { tallerId, sku: '1', nombre: 'Aceite', precioVenta: 40000, costoPromedio: 25000 },
    });
    const bahia = await prisma.bahia.create({ data: { tallerId, nombre: 'B1' } });
    const paquete = await prisma.paqueteServicio.create({
      data: { tallerId, nombre: 'Básico', precioManoObra: 80000, minutosEstimados: 60 },
    });
    const reserva = await prisma.reserva.create({
      data: {
        tallerId,
        motoId: moto.id,
        paqueteId: paquete.id,
        bahiaId: bahia.id,
        inicio: new Date('2026-01-05T15:00:00Z'),
        fin: new Date('2026-01-05T16:00:00Z'),
      },
    });
    const orden = (
      estado: 'ENTREGADA' | 'PAGADA',
      pagadaEn: Date,
      mano: number,
      reservaId?: string,
    ) =>
      prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado,
          entregadaEn: estado === 'ENTREGADA' ? pagadaEn : null,
          historial: { create: { tallerId, de: 'LISTA_PARA_ENTREGA', a: 'PAGADA', en: pagadaEn } },
          pagos: {
            create: {
              tallerId,
              valor: mano + 80000,
              metodo: 'EFECTIVO',
              registradoPor: a.id,
              registradoEn: pagadaEn,
            },
          },
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          reservaId: reservaId ?? null,
          mecanicoId: reservaId ? m.id : null,
          lineas: {
            create: [
              {
                tallerId,
                tipo: 'MANO_OBRA',
                descripcion: 'Mano',
                cantidad: 1,
                precioUnitario: mano,
                origen: 'PAQUETE',
              },
              {
                tallerId,
                tipo: 'REPUESTO',
                repuestoId: repuesto.id,
                descripcion: 'Aceite',
                cantidad: 2,
                precioUnitario: 40000,
                origen: 'PAQUETE',
              },
            ],
          },
          movimientos: {
            create: {
              tallerId,
              repuestoId: repuesto.id,
              tipo: 'SALIDA',
              cantidad: 2,
              costoUnitario: 25000,
              usuarioId: a.id,
              motivo: 'Entrega',
            },
          },
        },
      });
    // 23:30 del 31 en Colombia es 1 de febrero en UTC: cuenta en enero.
    await orden('ENTREGADA', new Date('2026-02-01T04:30:00Z'), 80000, reserva.id);
    await orden('ENTREGADA', new Date('2026-01-10T15:00:00Z'), 50000);
    // Pagada y sin entregar: la venta es del día del pago.
    await orden('PAGADA', new Date('2026-01-20T15:00:00Z'), 70000);
    // Fuera del rango.
    await orden('ENTREGADA', new Date('2026-02-01T05:00:00Z'), 999999);
    await orden('PAGADA', new Date('2026-02-01T05:00:00Z'), 777777);
  });

  const enero = '/ingresos?desde=2026-01-01&hasta=2026-01-31';

  it('coincide con la consulta SQL de control', async () => {
    const { body } = await http().get(enero).set('Authorization', admin).expect(200);
    const desde = new Date('2026-01-01T05:00:00Z');
    const hasta = new Date('2026-02-01T05:00:00Z');
    const [control] = await prisma.$queryRaw<
      { total: number; mano: number; rep: number; costo: number; ordenes: number }[]
    >`
      WITH vendidas AS (
        SELECT o.id FROM orden o
        WHERE o.estado IN ('PAGADA', 'ENTREGADA')
          AND (SELECT MIN(h.en) FROM historial_estado_orden h WHERE h.orden_id = o.id AND h.a = 'PAGADA') >= ${desde}
          AND (SELECT MIN(h.en) FROM historial_estado_orden h WHERE h.orden_id = o.id AND h.a = 'PAGADA') < ${hasta})
      SELECT
        (SELECT SUM(cantidad * precio_unitario) FROM linea_orden WHERE orden_id IN (SELECT id FROM vendidas))::float8 AS total,
        (SELECT SUM(cantidad * precio_unitario) FROM linea_orden WHERE tipo = 'MANO_OBRA' AND orden_id IN (SELECT id FROM vendidas))::float8 AS mano,
        (SELECT SUM(cantidad * precio_unitario) FROM linea_orden WHERE tipo = 'REPUESTO' AND orden_id IN (SELECT id FROM vendidas))::float8 AS rep,
        (SELECT SUM(cantidad * costo_unitario) FROM movimiento_inventario WHERE tipo = 'SALIDA' AND orden_id IN (SELECT id FROM vendidas))::float8 AS costo,
        (SELECT COUNT(*) FROM vendidas)::int AS ordenes`;

    expect(body).toMatchObject({
      ordenes: control!.ordenes,
      total: control!.total,
      manoObra: control!.mano,
      repuestos: control!.rep,
      costoRepuestos: control!.costo,
      margenRepuestos: control!.rep - control!.costo,
    });
    expect(body).toMatchObject({ ordenes: 3, total: 440000, margenRepuestos: 90000 });
    expect(body.porMecanico).toEqual([
      { nombre: 'Sin asignar', ordenes: 2, total: 280000, calificacion: null, encuestas: 0 },
      { nombre: 'Marta Mecánica', ordenes: 1, total: 160000, calificacion: null, encuestas: 0 },
    ]);
    expect(body.porPaquete.find((p: { nombre: string }) => p.nombre === 'Básico')).toEqual({
      nombre: 'Básico',
      ordenes: 1,
      total: 160000,
      calificacion: null,
      encuestas: 0,
    });
  });

  describe('caja', () => {
    /** Orden suelta con pagos en las fechas dadas, para probar la caja. */
    async function ordenConPagos(
      estado: 'ENTREGADA' | 'RECIBIDA',
      pagos: {
        valor: number;
        metodo: 'EFECTIVO' | 'BREB' | 'TARJETA';
        tipo: 'ABONO_RECEPCION' | 'ANTICIPO_PROPUESTA' | 'CIERRE';
        en: string;
        propuesta?: boolean;
      }[],
    ) {
      const moto = await prisma.moto.findFirstOrThrow();
      const por = await prisma.usuario.findFirstOrThrow({ where: { email: 'r@t.example' } });
      const orden = await prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId: moto.id,
          estado,
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
        },
      });
      for (const p of pagos) {
        const propuesta = p.propuesta
          ? await prisma.propuestaRepuesto.create({
              data: {
                tallerId,
                ordenId: orden.id,
                descripcion: 'Pastillas de freno',
                cantidad: 1,
                precioUnitario: p.valor,
                motivo: 'Desgaste',
                requierePagoAnticipado: true,
              },
            })
          : null;
        await prisma.pago.create({
          data: {
            tallerId,
            ordenId: orden.id,
            valor: p.valor,
            metodo: p.metodo,
            tipo: p.tipo,
            propuestaId: propuesta?.id ?? null,
            registradoPor: por.id,
            registradoEn: new Date(p.en),
          },
        });
      }
      return orden;
    }

    it('un anticipo cuenta el día que entró aunque la orden se entregue otro día', async () => {
      const orden = await ordenConPagos('ENTREGADA', [
        {
          valor: 30000,
          metodo: 'BREB',
          tipo: 'ANTICIPO_PROPUESTA',
          en: '2025-12-15T15:00:00Z',
          propuesta: true,
        },
        { valor: 90000, metodo: 'EFECTIVO', tipo: 'CIERRE', en: '2026-03-02T15:00:00Z' },
      ]);
      const diciembre = await http()
        .get('/ingresos?desde=2025-12-01&hasta=2025-12-31')
        .set('Authorization', admin)
        .expect(200);
      expect(diciembre.body.caja.total).toBe(30000);
      expect(diciembre.body.caja.porMedio).toEqual([{ metodo: 'BREB', total: 30000 }]);
      expect(diciembre.body.caja.movimientos).toEqual([
        {
          registradoEn: '2025-12-15T15:00:00.000Z',
          ordenNumero: orden.numero,
          concepto: 'Anticipo de repuesto: Pastillas de freno',
          metodo: 'BREB',
          valor: 30000,
          registradoPor: 'r@t.example',
        },
      ]);
      const marzo = await http()
        .get('/ingresos?desde=2026-03-01&hasta=2026-03-31')
        .set('Authorization', admin)
        .expect(200);
      expect(marzo.body.caja.movimientos).toMatchObject([
        { concepto: 'Pago final', metodo: 'EFECTIVO', valor: 90000 },
      ]);
    });

    it('la caja ordena los medios por total', async () => {
      await ordenConPagos('RECIBIDA', [
        { valor: 20000, metodo: 'EFECTIVO', tipo: 'ABONO_RECEPCION', en: '2026-06-10T15:00:00Z' },
        { valor: 50000, metodo: 'BREB', tipo: 'ABONO_RECEPCION', en: '2026-06-11T15:00:00Z' },
        { valor: 5000, metodo: 'EFECTIVO', tipo: 'ABONO_RECEPCION', en: '2026-06-12T15:00:00Z' },
      ]);
      const { body } = await http()
        .get('/ingresos?desde=2026-06-01&hasta=2026-06-30')
        .set('Authorization', admin)
        .expect(200);
      expect(body.caja.porMedio).toEqual([
        { metodo: 'BREB', total: 50000 },
        { metodo: 'EFECTIVO', total: 25000 },
      ]);
    });

    it('un pago a las 23:59 del último día entra', async () => {
      await ordenConPagos('RECIBIDA', [
        {
          valor: 20000,
          metodo: 'TARJETA',
          tipo: 'ABONO_RECEPCION',
          en: '2026-04-30T23:59:00-05:00',
        },
        {
          valor: 5000,
          metodo: 'EFECTIVO',
          tipo: 'ABONO_RECEPCION',
          en: '2026-05-01T00:00:00-05:00',
        },
      ]);
      const { body } = await http()
        .get('/ingresos?desde=2026-04-01&hasta=2026-04-30')
        .set('Authorization', admin)
        .expect(200);
      expect(body.caja.total).toBe(20000);
      expect(body.caja.movimientos).toMatchObject([
        { concepto: 'Anticipo en recepción', metodo: 'TARJETA' },
      ]);
    });
  });

  it('una venta con abono en un mes y cierre en otro cuenta en el mes del cierre', async () => {
    const orden = await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId: (await prisma.moto.findFirstOrThrow()).id,
        estado: 'PAGADA',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        lineas: {
          create: {
            tallerId,
            tipo: 'MANO_OBRA',
            descripcion: 'Mano',
            cantidad: 1,
            precioUnitario: 100000,
            origen: 'PAQUETE',
          },
        },
        historial: {
          create: {
            tallerId,
            de: 'LISTA_PARA_ENTREGA',
            a: 'PAGADA',
            en: new Date('2026-12-02T15:00:00Z'),
          },
        },
      },
    });
    const por = await prisma.usuario.findFirstOrThrow({ where: { email: 'r@t.example' } });
    await prisma.pago.createMany({
      data: [
        {
          tallerId,
          ordenId: orden.id,
          valor: 20000,
          metodo: 'EFECTIVO',
          tipo: 'ABONO_RECEPCION',
          registradoPor: por.id,
          registradoEn: new Date('2026-11-10T15:00:00Z'),
        },
        {
          tallerId,
          ordenId: orden.id,
          valor: 80000,
          metodo: 'EFECTIVO',
          tipo: 'CIERRE',
          registradoPor: por.id,
          registradoEn: new Date('2026-12-02T15:00:00Z'),
        },
      ],
    });
    const noviembre = await http()
      .get('/ingresos?desde=2026-11-01&hasta=2026-11-30')
      .set('Authorization', admin)
      .expect(200);
    expect(noviembre.body).toMatchObject({ ordenes: 0, total: 0 });
    const diciembre = await http()
      .get('/ingresos?desde=2026-12-01&hasta=2026-12-31')
      .set('Authorization', admin)
      .expect(200);
    expect(diciembre.body).toMatchObject({ ordenes: 1, total: 100000 });
  });

  it('exporta el mismo reporte en CSV', async () => {
    const res = await http()
      .get(enero.replace('?', '/csv?'))
      .set('Authorization', admin)
      .expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text).toContain('"Resumen","Total","3","440000"');
  });

  it('solo el admin lo ve y valida el rango', async () => {
    await http().get(enero).set('Authorization', recepcion).expect(403);
    await http().get(enero).expect(401);
    await http()
      .get('/ingresos?desde=2026-02-01&hasta=2026-01-01')
      .set('Authorization', admin)
      .expect(400);
  });
});
