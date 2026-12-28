import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, numeroOrden } from './apoyo/taller-de-prueba.js';

describe('Caja diaria (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  const fecha = '2026-01-15';
  const ruta = '/ingresos/caja';
  const consulta = `${ruta}?desde=${fecha}&hasta=${fecha}`;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  it('concilia anticipos, pagos, devoluciones y egresos por día de Bogotá y aísla cada taller', async () => {
    await prisma.$executeRaw`TRUNCATE usuario CASCADE`;
    const a = await crearTallerDePrueba(prisma, 'caja-prueba-a');
    const b = await crearTallerDePrueba(prisma, 'caja-prueba-b');
    const http = conTaller(app.getHttpServer(), a.slug);
    const otro = conTaller(app.getHttpServer(), b.slug);
    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'CJX12A',
        marca: 'Kuntur',
        modelo: 'KMAX',
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId: a.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'ENTREGADA',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'firma',
      },
    });
    const pago = (
      tipo: 'ABONO_RECEPCION' | 'CIERRE' | 'DEVOLUCION',
      metodo: 'EFECTIVO' | 'BREB' | 'TRANSFERENCIA' | 'TARJETA',
      valor: number,
      en: string,
    ) => ({
      tallerId: a.tallerId,
      ordenId: orden.id,
      registradoPor: a.recepcion.id,
      tipo,
      metodo,
      valor,
      registradoEn: new Date(en),
    });
    await prisma.pago.createMany({
      data: [
        pago('ABONO_RECEPCION', 'EFECTIVO', 20000, '2026-01-15T05:00:00Z'),
        pago('CIERRE', 'BREB', 15000, '2026-01-15T20:00:00Z'),
        pago('CIERRE', 'TARJETA', 4000, '2026-01-15T21:00:00Z'),
        pago('DEVOLUCION', 'TRANSFERENCIA', 500.25, '2026-01-15T21:00:00Z'),
        pago('DEVOLUCION', 'EFECTIVO', 3000, '2026-01-16T04:59:59Z'),
        pago('CIERRE', 'EFECTIVO', 80000, '2026-01-16T05:00:00Z'),
      ],
    });

    const { body: abierta } = await http
      .post(ruta)
      .set('Authorization', a.recepcion.token)
      .send({ fecha, baseEfectivo: 5000 })
      .expect(201);
    await http
      .post(ruta)
      .set('Authorization', a.admin.token)
      .send({ fecha, baseEfectivo: 100 })
      .expect(409);
    const dia = `${ruta}/${abierta.id}`;
    await otro
      .post(`${dia}/egresos`)
      .set('Authorization', b.admin.token)
      .send({ valor: 10, motivo: 'Transporte' })
      .expect(404);
    await otro.get(consulta).set('Authorization', b.admin.token).expect(200, []);
    await http.get(consulta).set('Authorization', a.mecanico.token).expect(403);

    await http
      .post(`${dia}/egresos`)
      .set('Authorization', a.recepcion.token)
      .send({ valor: 2000, motivo: 'Mensajería' })
      .expect(201);
    const contado = {
      EFECTIVO: 19000,
      BREB: 15000,
      TARJETA: 4000,
      TRANSFERENCIA: -500.25,
      OTRO: 0,
    };
    await http
      .post(`${dia}/cerrar`)
      .set('Authorization', a.recepcion.token)
      .send({ contado })
      .expect(400);
    const { body: cierre } = await http
      .post(`${dia}/cerrar`)
      .set('Authorization', a.recepcion.token)
      .send({ contado, nota: 'Faltante en efectivo' })
      .expect(200);
    expect(cierre.cierre).toMatchObject({
      por: 'recepcion@caja-prueba-a.example',
      nota: 'Faltante en efectivo',
      esperado: { EFECTIVO: 20000, BREB: 15000, TARJETA: 4000, TRANSFERENCIA: -500.25, OTRO: 0 },
      diferencia: { EFECTIVO: -1000, BREB: 0 },
    });
    await http
      .post(`${dia}/egresos`)
      .set('Authorization', a.admin.token)
      .send({ valor: 100, motivo: 'Mensajería' })
      .expect(409);

    await prisma.pago.create({ data: pago('CIERRE', 'BREB', 5000, '2026-01-15T22:00:00Z') });
    const { body: historial } = await http
      .get(consulta)
      .set('Authorization', a.admin.token)
      .expect(200);
    expect(historial[0].esperado.BREB).toBe(15000);

    const reapertura = { motivo: 'Pago del día registrado después del cierre' };
    await http
      .post(`${dia}/reabrir`)
      .set('Authorization', a.recepcion.token)
      .send(reapertura)
      .expect(403);
    await otro
      .post(`${dia}/reabrir`)
      .set('Authorization', b.admin.token)
      .send(reapertura)
      .expect(404);
    const { body: reabierta } = await http
      .post(`${dia}/reabrir`)
      .set('Authorization', a.admin.token)
      .send(reapertura)
      .expect(200);
    expect(reabierta).toMatchObject({ cierre: null, esperado: { BREB: 20000 } });
    expect(
      await prisma.auditoria.findFirst({
        where: { entidadId: abierta.id, accion: 'REABRIR_CAJA' },
      }),
    ).toMatchObject({
      tallerId: a.tallerId,
      usuarioId: a.admin.id,
      datos: { motivo: reapertura.motivo, cierre: { esperado: { BREB: 15000 } } },
    });

    const cerrar = () =>
      http
        .post(`${dia}/cerrar`)
        .set('Authorization', a.admin.token)
        .send({ contado: { ...contado, EFECTIVO: 20000, BREB: 20000 } });
    const simultaneos = await Promise.all([cerrar(), cerrar()]);
    expect(simultaneos.map(({ status }) => status).sort()).toEqual([200, 409]);
  });
});
