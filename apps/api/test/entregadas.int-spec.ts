import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Órdenes entregadas (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let recepcion: string;
  let mecanico: string;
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
    const r = await prisma.usuario.create({
      data: { email: 'r@t.example', membresias: { create: { tallerId, rol: 'RECEPCION' } } },
    });
    const m = await prisma.usuario.create({
      data: { email: 'm@t.example', membresias: { create: { tallerId, rol: 'MECANICO' } } },
    });
    recepcion = `Bearer ${await tokens.firmar({ id: r.id, rol: 'RECEPCION', tallerId })}`;
    mecanico = `Bearer ${await tokens.firmar({ id: m.id, rol: 'MECANICO', tallerId })}`;

    const cu = await prisma.usuario.create({ data: { email: 'c@t.example' } });
    const cliente = await prisma.cliente.create({
      data: { tallerId, usuarioId: cu.id, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() },
    });
    const moto = (placa: string) =>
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
        },
      });
    const orden = (motoId: string, estado: 'ENTREGADA' | 'PAGADA', entregadaEn: Date | null) =>
      prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId,
          estado,
          entregadaEn,
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          lineas: {
            create: {
              tallerId,
              tipo: 'MANO_OBRA',
              descripcion: 'Mantenimiento',
              cantidad: 2,
              precioUnitario: 50000,
              origen: 'PAQUETE',
            },
          },
        },
      });
    const a = await moto('ABC12D');
    const b = await moto('XYZ98E');
    // 23:30 del 10 en Colombia ya es 11 en UTC: cuenta el 10.
    await orden(a.id, 'ENTREGADA', new Date('2026-01-11T04:30:00Z'));
    await orden(b.id, 'ENTREGADA', new Date('2026-01-12T15:00:00Z'));
    await orden(a.id, 'ENTREGADA', new Date('2026-02-03T15:00:00Z'));
    await orden(b.id, 'PAGADA', null);
  });

  const url = (q: string) => `/ordenes/entregadas?${q}`;

  it('lista las entregadas del rango, la más reciente primero, con su total', async () => {
    const { body } = await http()
      .get(url('desde=2026-01-10&hasta=2026-01-31'))
      .set('Authorization', recepcion)
      .expect(200);
    expect(body.filas.map((o: { placa: string }) => o.placa)).toEqual(['XYZ98E', 'ABC12D']);
    expect(body.filas[0]).toMatchObject({
      estado: 'ENTREGADA',
      servicio: 'Mantenimiento',
      total: 100000,
      entregadaEn: '2026-01-12T15:00:00.000Z',
    });
  });

  it('filtra por placa sin importar mayúsculas', async () => {
    const { body } = await http()
      .get(url('desde=2026-01-01&hasta=2026-02-28&placa=abc12'))
      .set('Authorization', recepcion)
      .expect(200);
    expect(body).toMatchObject({ total: 2 });
    expect(body.filas).toHaveLength(2);
  });

  it('es solo para el mostrador y valida el rango', async () => {
    await http()
      .get(url('desde=2026-01-01&hasta=2026-01-31'))
      .set('Authorization', mecanico)
      .expect(403);
    await http().get(url('desde=2026-01-01&hasta=2026-01-31')).expect(401);
    await http()
      .get(url('desde=2026-02-01&hasta=2026-01-01'))
      .set('Authorization', recepcion)
      .expect(400);
  });
});
