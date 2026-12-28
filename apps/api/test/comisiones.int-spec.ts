import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import {
  conTaller,
  crearPersonal,
  crearTallerDePrueba,
  firmarToken,
  numeroOrden,
} from './apoyo/taller-de-prueba.js';

describe('Comisiones por mes', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ALMACEN)
      .useValue(new AlmacenEnMemoria())
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => app.close());

  it('separa mecánicos, congela la liquidación y no descuenta la devolución de un excedente', async () => {
    const sufijo = randomUUID().slice(0, 8);
    const a = await crearTallerDePrueba(prisma, `comisiones-a-${sufijo}`);
    const b = await crearTallerDePrueba(prisma, `comisiones-b-${sufijo}`);
    const segundo = await crearPersonal(
      prisma,
      a.tallerId,
      `segundo@${a.slug}.example`,
      'MECANICO',
    );
    const tokenSegundo = await firmarToken({ id: segundo, tallerId: a.tallerId, rol: 'MECANICO' });
    const http = conTaller(app.getHttpServer(), a.slug);
    const otro = conTaller(app.getHttpServer(), b.slug);
    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'COM12A',
        marca: 'Kuntur',
        modelo: 'KMAX',
        cilindraje: 155,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId: a.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'RECIBIDA',
        kmIngreso: 1000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'firma',
        total: 100000,
      },
    });
    const primera = await prisma.lineaOrden.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        tipo: 'MANO_OBRA',
        descripcion: 'Frenos',
        cantidad: 1,
        precioUnitario: 60000,
        origen: 'PAQUETE',
      },
    });
    const segunda = await prisma.lineaOrden.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        tipo: 'MANO_OBRA',
        descripcion: 'Luces',
        cantidad: 2,
        precioUnitario: 20000,
        origen: 'ADICIONAL',
      },
    });
    await http
      .put('/comisiones/tarifas/' + a.mecanico.id)
      .set('Authorization', a.admin.token)
      .send({ tipo: 'PORCENTAJE', valor: 20 })
      .expect(200);
    await http
      .put('/comisiones/tarifas/' + segundo)
      .set('Authorization', a.admin.token)
      .send({ tipo: 'FIJA', valor: 3000 })
      .expect(200);
    const asignar = (lineaId: string, mecanicoId: string) =>
      http
        .put(`/comisiones/ordenes/${orden.id}/lineas/${lineaId}`)
        .set('Authorization', a.recepcion.token)
        .send({ mecanicoId });
    await asignar(primera.id, b.mecanico.id).expect(404);
    await asignar(primera.id, a.mecanico.id).expect(200);
    await asignar(segunda.id, segundo).expect(200);
    const reporte = (mes: string, token = a.admin.token) =>
      http.get('/comisiones').query({ mes }).set('Authorization', token);
    await reporte('2025-01', a.cliente.token).expect(403);
    await reporte('2025-01').expect(200, { mes: '2025-01', liquidadoEn: null, movimientos: [] });
    await prisma.orden.update({
      where: { id: orden.id },
      data: {
        estado: 'ENTREGADA',
        entregadaEn: new Date('2025-01-06T14:00:00Z'),
      },
    });
    await asignar(primera.id, segundo).expect(409);
    // Al pagar todo por anticipado, la transición PAGADA existe sin un movimiento CIERRE adicional.
    await prisma.pago.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        metodo: 'EFECTIVO',
        tipo: 'ABONO_RECEPCION',
        valor: 125000,
        registradoPor: a.recepcion.id,
        registradoEn: new Date('2025-01-05T14:00:00Z'),
      },
    });
    // El excedente devuelto en el mismo mes de la venta tampoco baja la comisión.
    await prisma.pago.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        metodo: 'EFECTIVO',
        tipo: 'DEVOLUCION',
        valor: 5000,
        registradoPor: a.recepcion.id,
        registradoEn: new Date('2025-01-06T15:00:00Z'),
      },
    });
    await prisma.historialEstadoOrden.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        a: 'PAGADA',
        en: new Date('2025-01-06T13:00:00Z'),
      },
    });
    const { body: propia } = await reporte('2025-01', tokenSegundo).expect(200);
    expect(propia.movimientos).toEqual([
      expect.objectContaining({
        mecanicoId: segundo,
        manoObra: 40000,
        comision: 6000,
        numeroOrden: orden.numero,
      }),
    ]);
    const { body: aislada } = await otro
      .get('/comisiones?mes=2025-01')
      .set('Authorization', b.admin.token)
      .expect(200);
    expect(aislada.movimientos).toEqual([]);
    await http
      .post('/comisiones/liquidar')
      .set('Authorization', tokenSegundo)
      .send({ mes: '2025-01' })
      .expect(403);
    const liquidar = () =>
      http
        .post('/comisiones/liquidar')
        .set('Authorization', a.admin.token)
        .send({ mes: '2025-01' });
    const cierres = await Promise.all([liquidar(), liquidar()]);
    expect(cierres.map(({ status }) => status).sort()).toEqual([201, 409]);
    const { body: cerrada } = await reporte('2025-01').expect(200);
    expect(cerrada.movimientos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ mecanicoId: a.mecanico.id, manoObra: 60000, comision: 12000 }),
        expect.objectContaining({ mecanicoId: segundo, manoObra: 40000, comision: 6000 }),
      ]),
    );
    await prisma.lineaOrden.update({ where: { id: primera.id }, data: { precioUnitario: 80000 } });
    await prisma.pago.create({
      data: {
        tallerId: a.tallerId,
        ordenId: orden.id,
        metodo: 'EFECTIVO',
        tipo: 'DEVOLUCION',
        valor: 20000,
        registradoPor: a.recepcion.id,
        registradoEn: new Date('2025-02-07T14:00:00Z'),
      },
    });
    await reporte('2025-01').expect(200, cerrada);
    const { body: febrero } = await reporte('2025-02').expect(200);
    expect(febrero.movimientos).toEqual([]);
    const csv = await http
      .get('/comisiones/csv?mes=2025-01')
      .set('Authorization', tokenSegundo)
      .expect(200);
    expect(csv.text).toContain('6000');
    expect(csv.text).not.toContain('12000');
  });

  it('devolver el anticipo de una orden cancelada no le descuenta comisión al mecánico', async () => {
    const taller = await crearTallerDePrueba(prisma, `comisiones-c-${randomUUID().slice(0, 8)}`);
    const { tallerId } = taller;
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: taller.cliente.clienteId,
        placa: 'CAN12A',
        marca: 'Kuntur',
        modelo: 'KMAX',
        cilindraje: 155,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
    await prisma.tarifaComision.create({
      data: { tallerId, mecanicoId: taller.mecanico.id, tipo: 'PORCENTAJE', valor: 20 },
    });
    const pago = { tallerId, metodo: 'EFECTIVO', registradoPor: taller.recepcion.id } as const;
    await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'CANCELADA',
        kmIngreso: 1000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'firma',
        total: 80000,
        lineas: {
          create: {
            tallerId,
            tipo: 'MANO_OBRA',
            descripcion: 'Frenos',
            cantidad: 1,
            precioUnitario: 80000,
            origen: 'PAQUETE',
            mecanicoId: taller.mecanico.id,
          },
        },
        pagos: {
          create: [
            {
              ...pago,
              tipo: 'ABONO_RECEPCION',
              valor: 50000,
              registradoEn: new Date('2025-03-05T14:00:00Z'),
            },
            {
              ...pago,
              tipo: 'DEVOLUCION',
              valor: 50000,
              registradoEn: new Date('2025-03-06T14:00:00Z'),
            },
          ],
        },
      },
    });

    const { body } = await conTaller(app.getHttpServer(), taller.slug)
      .get('/comisiones?mes=2025-03')
      .set('Authorization', taller.admin.token)
      .expect(200);

    expect(body.movimientos).toEqual([]);
  });
});
