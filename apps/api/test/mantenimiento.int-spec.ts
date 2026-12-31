import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ProgramadorMantenimiento } from '../src/modules/mantenimiento/infrastructure/programador-mantenimiento.js';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { RevisarMantenimiento } from '../src/modules/mantenimiento/application/revisar-mantenimiento.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { tallerId, numeroOrden } from './apoyo/taller-de-prueba.js';

const DIA_MS = 86_400_000;
// 7:00 a. m. en Colombia.
const HOY = new Date('2027-03-01T12:00:00Z');
const dias = (d: number) => new Date(HOY.getTime() + d * DIA_MS);

/** El caso de uso corre dentro de un taller; el programador los recorre solo. */
const enTaller = <T>(fn: () => Promise<T>): Promise<T> => ContextoTaller.ejecutar(tallerId, fn);

describe('Mantenimiento predictivo y vencimientos (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let revisar: RevisarMantenimiento;
  let motoId: string;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    revisar = app.get(RevisarMantenimiento);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox, tarea_diaria CASCADE`;
    const u = await prisma.usuario.create({
      data: {
        email: 'ana@correo.example',
        clientes: { create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() } },
      },
      include: { clientes: true },
    });
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: u.clientes[0]!.id,
        placa: 'ABC12D',
        marca: 'MXT',
        modelo: 'BRS 125',
        anio: 2024,
        cilindraje: 125,
        kmActual: 10_000,
        kmActualEn: dias(-10),
        kmDiario: 20,
        venceSoat: new Date('2027-03-31'),
      },
    });
    motoId = moto.id;
    const aceite = await prisma.repuesto.create({
      data: {
        tallerId,
        sku: 'ACE',
        nombre: 'Aceite 20W50',
        precioVenta: 1,
        vidaKm: 3_000,
        vidaDias: 90,
      },
    });
    const bujia = await prisma.repuesto.create({
      data: { tallerId, sku: 'BUJ', nombre: 'Bujía', precioVenta: 1, vidaKm: 8_000 },
    });
    const orden = await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'ENTREGADA',
        kmIngreso: 7_500,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
      },
    });
    await prisma.repuestoInstalado.createMany({
      data: [
        {
          tallerId,
          motoId,
          repuestoId: aceite.id,
          vidaKm: 3000,
          vidaDias: 90,
          vidaTiempo: 90,
          ordenId: orden.id,
          kmInstalacion: 7_500,
          instaladoEn: dias(-40),
        },
        {
          tallerId,
          motoId,
          repuestoId: bujia.id,
          vidaKm: 8000,
          ordenId: orden.id,
          kmInstalacion: 7_500,
          instaladoEn: dias(-40),
        },
      ],
    });
  });

  const avisos = () =>
    prisma.outbox.findMany({
      where: { tipo: 'mantenimiento.aviso_programado' },
      orderBy: { ocurridoEn: 'asc' },
    });

  it('avisa el aceite por km y el SOAT a 30 días; la bujía todavía no', async () => {
    await enTaller(() => revisar.ejecutar(HOY));

    const eventos = await avisos();
    expect(eventos.map((e) => e.payload)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          motoId,
          tipo: 'REPUESTO',
          detalle: 'Aceite 20W50 (Inventario del taller)',
          dias: 15,
        }),
        expect.objectContaining({ motoId, tipo: 'SOAT', detalle: '2027-03-31', dias: 30 }),
      ]),
    );
    expect(eventos).toHaveLength(2);
  });

  it('avisa el regreso por un servicio una semana antes y el día que toca, sin repetirlo', async () => {
    const orden = await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'ENTREGADA',
        entregadaEn: dias(-38),
        kmIngreso: 7_500,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        lineas: {
          create: {
            tallerId,
            tipo: 'MANO_OBRA',
            descripcion: 'Alineación',
            cantidad: 1,
            precioUnitario: 1,
            origen: 'PAQUETE',
            vidaDefinida: true,
            vidaTiempo: 45,
            regresoSinCosto: true,
          },
        },
      },
    });
    const deRegreso = async () =>
      (await avisos())
        .map((a) => a.payload as { tipo: string; detalle: string; dias: number })
        .filter((p) => p.tipo === 'REGRESO')
        .map((p) => [p.detalle, p.dias]);

    await enTaller(() => revisar.ejecutar(HOY));
    await enTaller(() => revisar.ejecutar(dias(1)));
    expect(await deRegreso()).toEqual([['Alineación, sin costo', 7]]);
    await enTaller(() => revisar.ejecutar(dias(7)));
    await enTaller(() => revisar.ejecutar(dias(20)));
    expect(await deRegreso()).toEqual([
      ['Alineación, sin costo', 7],
      ['Alineación, sin costo', 0],
    ]);

    await prisma.lineaOrden.updateMany({
      where: { ordenId: orden.id },
      data: { regresoCerradoEn: dias(20) },
    });
    await prisma.avisoMantenimiento.deleteMany({ where: { clave: { startsWith: 'REGRESO' } } });
    await enTaller(() => revisar.ejecutar(dias(21)));
    expect(await deRegreso()).toHaveLength(2);
  });

  it('no repite el aviso del repuesto antes de 7 días ni el del SOAT en el mismo umbral', async () => {
    await enTaller(() => revisar.ejecutar(HOY));
    await enTaller(() => revisar.ejecutar(HOY));
    await enTaller(() => revisar.ejecutar(dias(3)));
    expect(await avisos()).toHaveLength(2);

    await enTaller(() => revisar.ejecutar(dias(7)));
    const eventos = await avisos();
    expect(eventos).toHaveLength(3);
    expect(eventos[2]!.payload).toEqual(expect.objectContaining({ tipo: 'REPUESTO' }));

    await enTaller(() => revisar.ejecutar(dias(16)));
    expect((await avisos()).map((e) => e.payload)).toContainEqual(
      expect.objectContaining({ tipo: 'SOAT', dias: 15 }),
    );
  });

  it('un repuesto reemplazado o un cliente con datos borrados no reciben avisos', async () => {
    await prisma.repuestoInstalado.updateMany({ data: { reemplazadoEn: dias(-1) } });
    await prisma.moto.update({ where: { id: motoId }, data: { venceSoat: null } });
    await enTaller(() => revisar.ejecutar(HOY));
    expect(await avisos()).toHaveLength(0);

    await prisma.repuestoInstalado.updateMany({ data: { reemplazadoEn: null } });
    await prisma.cliente.updateMany({ data: { borradoAtendidoEn: dias(-1) } });
    await enTaller(() => revisar.ejecutar(HOY));
    expect(await avisos()).toHaveLength(0);
  });

  it('la tarea corre una vez al día, desde las 7:00 a. m. de Colombia', async () => {
    const programador = app.get(ProgramadorMantenimiento);
    expect(await programador.correrSiToca(new Date('2027-03-01T11:59:00Z'))).toBe(false);
    expect(await programador.correrSiToca(HOY)).toBe(true);
    expect(await programador.correrSiToca(new Date('2027-03-01T20:00:00Z'))).toBe(false);
    expect(await programador.correrSiToca(dias(1))).toBe(true);
  });
});
