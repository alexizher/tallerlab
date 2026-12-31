import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

const DIA_MS = 86_400_000;
const haceDias = (dias: number) => new Date(Date.now() - dias * DIA_MS);

describe('Garantías al abrir una orden (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let recepcion: string;
  let cliente: string;
  let motoId: string;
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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox CASCADE`;
    const tokens = app.get(TokenAcceso);
    const r = await prisma.usuario.create({
      data: { email: 'r@t.example', membresias: { create: { tallerId, rol: 'RECEPCION' } } },
    });
    recepcion = `Bearer ${await tokens.firmar({ id: r.id, rol: 'RECEPCION', tallerId })}`;
    const cu = await prisma.usuario.create({
      data: {
        email: 'c@t.example',
        clientes: { create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() } },
      },
      include: { clientes: true },
    });
    cliente = `Bearer ${await tokens.firmar({ id: cu.id, rol: 'CLIENTE', tallerId })}`;
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: cu.clientes[0]!.id,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    motoId = moto.id;
    const repuesto = await prisma.repuesto.create({
      data: { tallerId, sku: '1', nombre: 'Pastillas', precioVenta: 1 },
    });
    const entregada = (dias: number, trabajo: string) =>
      prisma.orden.create({
        data: {
          tallerId,
          numero: numeroOrden(),
          motoId,
          estado: 'ENTREGADA',
          entregadaEn: haceDias(dias),
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          lineas: {
            create: {
              tallerId,
              tipo: 'MANO_OBRA',
              descripcion: trabajo,
              cantidad: 1,
              precioUnitario: 1,
              origen: 'PAQUETE',
            },
          },
        },
      });
    const reciente = await entregada(5, 'Cambio de aceite');
    await entregada(60, 'Revisión vencida');
    const instalar = (garantiaHasta: Date, reemplazadoEn: Date | null = null) =>
      prisma.repuestoInstalado.create({
        data: {
          tallerId,
          motoId,
          repuestoId: repuesto.id,
          ordenId: reciente.id,
          kmInstalacion: 1,
          instaladoEn: haceDias(5),
          garantiaHasta,
          reemplazadoEn,
        },
      });
    await instalar(haceDias(-85));
    await instalar(haceDias(2));
    await instalar(haceDias(-85), haceDias(1));
  });

  it('avisa los repuestos y trabajos vigentes, sin vencidos ni reemplazados', async () => {
    const { body } = await http()
      .get(`/motos/${motoId}/garantias`)
      .set('Authorization', recepcion)
      .expect(200);
    expect(body.map((g: { tipo: string; descripcion: string }) => [g.tipo, g.descripcion])).toEqual(
      [
        ['TRABAJO', 'Cambio de aceite'],
        ['REPUESTO', 'Pastillas'],
      ],
    );
  });

  it('da lo que el mecánico anotó al poner cada pieza, sin lo reemplazado ni lo que no tiene km', async () => {
    const { ordenId } = await prisma.repuestoInstalado.findFirstOrThrow({ where: { motoId } });
    const poner = (descripcion: string, vidaKm: number | null, reemplazadoEn: Date | null = null) =>
      prisma.repuestoInstalado.create({
        data: {
          tallerId,
          motoId,
          ordenId,
          descripcion,
          marca: 'Lubrio',
          kmInstalacion: 12_000,
          instaladoEn: haceDias(5),
          vidaKm,
          reemplazadoEn,
        },
      });
    await poner('Aceite 10W40', 10_000);
    await poner('Aceite 20W50', 2_500, haceDias(1));
    await poner('Batería', null);

    const ruta = `/motos/${motoId}/cambios-anotados`;
    const { body } = await http().get(ruta).set('Authorization', recepcion).expect(200);
    expect(body).toEqual([
      { descripcion: 'Aceite 10W40', marca: 'Lubrio', kmInstalacion: 12_000, vidaKm: 10_000 },
    ]);
    await http().get(ruta).set('Authorization', cliente).expect(403);
    await http()
      .get('/motos/00000000-0000-4000-8000-000000000000/cambios-anotados')
      .set('Authorization', recepcion)
      .expect(404);
  });

  it('el cliente no lo consulta y una moto inexistente da 404', async () => {
    await http().get(`/motos/${motoId}/garantias`).set('Authorization', cliente).expect(403);
    await http()
      .get('/motos/00000000-0000-4000-8000-000000000000/garantias')
      .set('Authorization', recepcion)
      .expect(404);
  });
});
