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

describe('Repositorios bajo el contexto de taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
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
  });

  async function ordenPagada(taller: TallerDePrueba, placa: string, valor: number) {
    const moto = await prisma.moto.create({
      data: {
        tallerId: taller.tallerId,
        clienteId: taller.cliente.clienteId,
        placa,
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    const pagadaEn = new Date();
    await prisma.orden.create({
      data: {
        tallerId: taller.tallerId,
        numero: numeroOrden(),
        motoId: moto.id,
        estado: 'PAGADA',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        historial: {
          create: {
            tallerId: taller.tallerId,
            de: 'LISTA_PARA_ENTREGA',
            a: 'PAGADA',
            en: pagadaEn,
          },
        },
        pagos: {
          create: {
            tallerId: taller.tallerId,
            valor,
            metodo: 'EFECTIVO',
            registradoPor: taller.admin.id,
            registradoEn: pagadaEn,
          },
        },
        lineas: {
          create: {
            tallerId: taller.tallerId,
            tipo: 'MANO_OBRA',
            descripcion: 'Mano',
            cantidad: 1,
            precioUnitario: valor,
            origen: 'ADICIONAL',
          },
        },
      },
    });
  }

  it('el informe de ingresos del taller A no suma pagos del taller B', async () => {
    await ordenPagada(a, 'AAA11A', 100000);
    await ordenPagada(b, 'BBB22B', 700000);
    const hoy = new Date().toISOString().slice(0, 10);
    const ayer = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const consulta = `/ingresos?desde=${ayer}&hasta=${hoy}`;

    const reporteA = await enA().get(consulta).set('Authorization', a.admin.token).expect(200);
    const reporteB = await enB().get(consulta).set('Authorization', b.admin.token).expect(200);

    expect(reporteA.body.ordenes).toBe(1);
    expect(reporteA.body.total).toBe(100000);
    expect(reporteA.body.caja.total).toBe(100000);
    expect(reporteB.body.total).toBe(700000);
    expect(reporteB.body.caja.total).toBe(700000);
  });

  it('el directorio de clientes de A no lista clientes de B', async () => {
    const listaA = await enA().get('/clientes').set('Authorization', a.recepcion.token).expect(200);
    const nombres = listaA.body.map((c: { id: string }) => c.id);

    expect(nombres).toEqual([a.cliente.clienteId]);
    expect(nombres).not.toContain(b.cliente.clienteId);
  });

  it('mover stock en A no bloquea ni toca repuestos de B', async () => {
    const repuesto = (tallerId: string, sku: string) =>
      prisma.repuesto.create({
        data: {
          tallerId,
          sku,
          nombre: 'Aceite',
          precioVenta: 40000,
          costoPromedio: 25000,
          stock: 5,
        },
      });
    const enTallerA = await repuesto(a.tallerId, 'A1');
    const enTallerB = await repuesto(b.tallerId, 'B1');
    const entrada = { cantidad: 3, costoUnitario: 25000 };

    await enA()
      .post(`/inventario/repuestos/${enTallerA.id}/entradas`)
      .set('Authorization', a.admin.token)
      .send(entrada)
      .expect(204);
    // El repuesto de B no existe para el taller A.
    const cruzado = await enA()
      .post(`/inventario/repuestos/${enTallerB.id}/entradas`)
      .set('Authorization', a.admin.token)
      .send(entrada);

    expect(cruzado.status).toBeGreaterThanOrEqual(400);
    expect(cruzado.status).toBeLessThan(500);
    expect(
      Number((await prisma.repuesto.findUniqueOrThrow({ where: { id: enTallerA.id } })).stock),
    ).toBe(8);
    expect(
      Number((await prisma.repuesto.findUniqueOrThrow({ where: { id: enTallerB.id } })).stock),
    ).toBe(5);
    expect(await prisma.movimientoInventario.count({ where: { tallerId: b.tallerId } })).toBe(0);
  });
});
