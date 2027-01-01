import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Historial de cobros (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let recepcion: string;
  let mecanico: string;
  let cliente: string;
  let kmax: string;
  let otroTaller: string;
  const http = () => conTaller(app.getHttpServer());

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    otroTaller = (await crearTallerDePrueba(prisma, 'otro-historial')).tallerId;
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  async function token(rol: RolMembresia | 'CLIENTE') {
    const u = await prisma.usuario.create({
      data: {
        email: `${rol}@historial.example`,
        ...(rol === 'CLIENTE' ? {} : { membresias: { create: { tallerId, rol } } }),
      },
    });
    return `Bearer ${await app.get(TokenAcceso).firmar({ id: u.id, rol, tallerId })}`;
  }

  async function moto(taller: string, placa: string, modelo: string) {
    const dueno = await prisma.cliente.create({
      data: {
        taller: { connect: { id: taller } },
        usuario: { create: { email: `${placa}.${taller}@historial.example` } },
        nombre: placa,
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    const creada = await prisma.moto.create({
      data: {
        tallerId: taller,
        clienteId: dueno.id,
        placa,
        marca: 'Kuntur',
        modelo,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    return creada.id;
  }

  async function cobrar(
    taller: string,
    motoId: string,
    linea: { precioUnitario: number; marca?: string; descripcion?: string },
    orden: { creadaEn: string; estado?: 'ENTREGADA' | 'CANCELADA' },
  ) {
    await prisma.orden.create({
      data: {
        tallerId: taller,
        numero: numeroOrden(),
        motoId,
        estado: orden.estado ?? 'ENTREGADA',
        creadaEn: new Date(orden.creadaEn),
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        lineas: {
          create: {
            tallerId: taller,
            tipo: 'REPUESTO',
            descripcion: 'Bujía',
            cantidad: 1,
            origen: 'ADICIONAL',
            ...linea,
          },
        },
      },
    });
  }

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox CASCADE`;
    recepcion = await token('RECEPCION');
    mecanico = await token('MECANICO');
    cliente = await token('CLIENTE');
    kmax = await moto(tallerId, 'ABC12D', 'KMAX');
  });

  const consultar = (query: Record<string, string>, quien = recepcion) =>
    http()
      .get('/historial-cobros')
      .query({ motoId: kmax, tipo: 'REPUESTO', descripcion: 'bujía', ...query })
      .set('Authorization', quien);

  it('da el último precio del modelo y las marcas, sin contar canceladas', async () => {
    const ktz = await moto(tallerId, 'XYZ98A', 'KTZ 150');
    await cobrar(
      tallerId,
      kmax,
      { precioUnitario: 18000, marca: 'CHISPAX' },
      { creadaEn: '2026-10-01' },
    );
    await cobrar(
      tallerId,
      ktz,
      { precioUnitario: 25000, marca: 'Ignis' },
      { creadaEn: '2026-11-01' },
    );
    await cobrar(
      tallerId,
      kmax,
      { precioUnitario: 99000, marca: 'Mala' },
      { creadaEn: '2026-12-01', estado: 'CANCELADA' },
    );

    const res = await consultar({}).expect(200);

    expect(res.body.ultimo).toMatchObject({ precioUnitario: 18000, vehiculo: 'Kuntur KMAX' });
    expect([...res.body.marcas].sort()).toEqual(['CHISPAX', 'Ignis']);
  });

  it('no muestra lo que cobra otro taller', async () => {
    const ajena = await moto(otroTaller, 'ABC12D', 'KMAX');
    await cobrar(
      otroTaller,
      ajena,
      { precioUnitario: 18000, marca: 'CHISPAX' },
      { creadaEn: '2026-10-01' },
    );

    const res = await consultar({}).expect(200);

    expect(res.body).toEqual({ ultimo: null, marcas: [] });
    await consultar({ motoId: ajena }).expect(404);
  });

  it('busca los comodines como texto y no como patrón', async () => {
    await cobrar(
      tallerId,
      kmax,
      { precioUnitario: 40000, descripcion: 'Aceite 100% sintético' },
      { creadaEn: '2026-10-01' },
    );
    for (let i = 0; i < 50; i++) {
      await cobrar(
        tallerId,
        kmax,
        { precioUnitario: 1000, descripcion: `Aceite 100 ${i} sintético` },
        { creadaEn: '2026-11-01' },
      );
    }

    const res = await consultar({ descripcion: 'aceite 100% sintético' }).expect(200);

    expect(res.body.ultimo).toMatchObject({ precioUnitario: 40000 });
    await consultar({ descripcion: 'aceite\\' }).expect(200);
  });

  it('el mecánico ve precio, día y modelo, sin nada que identifique la orden', async () => {
    await cobrar(tallerId, kmax, { precioUnitario: 18000 }, { creadaEn: '2026-10-02T03:00:00Z' });

    const res = await consultar({}, mecanico).expect(200);

    expect(res.body).toEqual({
      ultimo: { precioUnitario: 18000, fecha: '2026-10-01', vehiculo: 'Kuntur KMAX' },
      marcas: [],
    });
  });

  it('valida la consulta y es solo para el personal', async () => {
    await consultar({ descripcion: 'b' }).expect(400);
    await consultar({ motoId: 'x' }).expect(400);
    await consultar({}, cliente).expect(403);
  });
});
