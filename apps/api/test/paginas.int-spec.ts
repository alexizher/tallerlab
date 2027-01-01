import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { FILAS_POR_PAGINA } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

const TOTAL = FILAS_POR_PAGINA + 3;
const dos = (n: number) => String(n).padStart(2, '0');
const serie = Array.from({ length: TOTAL }, (_, i) => i);

describe('Páginas en las listas del taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let admin: string;
  let recepcion: string;
  let mecanico: string;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, cotizacion, repuesto, auditoria, outbox CASCADE`;
    const tokens = app.get(TokenAcceso);
    const entrar = async (rol: 'ADMIN' | 'RECEPCION' | 'MECANICO') => {
      const { id } = await prisma.usuario.create({
        data: { email: `${rol}@t.example`, membresias: { create: { tallerId, rol } } },
      });
      return `Bearer ${await tokens.firmar({ id, rol, tallerId })}`;
    };
    admin = await entrar('ADMIN');
    recepcion = await entrar('RECEPCION');
    mecanico = await entrar('MECANICO');
    await sembrar();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  async function sembrar() {
    const motos: string[] = [];
    for (const i of serie) {
      const usuario = await prisma.usuario.create({ data: { email: `c${i}@t.example` } });
      const cliente = await prisma.cliente.create({
        data: {
          tallerId,
          usuarioId: usuario.id,
          nombre: `Cliente ${dos(i)}`,
          aceptaTratamientoDatosEn: new Date(),
        },
      });
      const moto = await prisma.moto.create({
        data: {
          tallerId,
          clienteId: cliente.id,
          placa: `AB${i % 2}${dos(i)}D`,
          marca: 'Kuntur',
          modelo: 'KMAX',
          anio: 2023,
          cilindraje: 155,
          kmActual: 1,
          kmActualEn: new Date(),
        },
      });
      motos.push(moto.id);
    }
    // Todas a la misma hora: el orden entre páginas no puede depender solo de la fecha.
    const entregadaEn = new Date('2026-01-12T15:00:00Z');
    await prisma.orden.createMany({
      data: motos.map((motoId) => ({
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'ENTREGADA' as const,
        entregadaEn,
        creadaEn: entregadaEn,
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
      })),
    });
    await prisma.repuesto.createMany({
      data: serie.map((i) => ({
        tallerId,
        sku: `S-${dos(i)}`,
        nombre: 'Bujía repetida',
        stock: 1,
        costoPromedio: 1000,
        precioVenta: 2000,
      })),
    });
    for (let i = 0; i < TOTAL; i++) {
      await conTaller(app.getHttpServer())
        .post('/cotizaciones')
        .set('Authorization', admin)
        .send({
          motoId: motos[0],
          vigenciaDias: 7,
          lineas: [{ tipo: 'MANO_OBRA', descripcion: 'Revisión', cantidad: 1, precioUnitario: 1 }],
        })
        .expect(201);
    }
  }

  const pedir = (ruta: string, token = admin) =>
    conTaller(app.getHttpServer()).get(ruta).set('Authorization', token);

  it.each([
    ['/clientes/lista?'],
    ['/inventario/repuestos/lista?'],
    ['/cotizaciones?'],
    ['/ordenes/entregadas?desde=2026-01-01&hasta=2026-01-31&'],
  ])('%s reparte todas las filas sin repetir ni perder ninguna', async (ruta) => {
    const primera = (await pedir(ruta).expect(200)).body;
    const segunda = (await pedir(`${ruta}pagina=2`).expect(200)).body;
    expect(primera).toMatchObject({ pagina: 1, total: TOTAL, porPagina: FILAS_POR_PAGINA });
    expect(primera.filas).toHaveLength(FILAS_POR_PAGINA);
    expect(segunda.filas).toHaveLength(TOTAL - FILAS_POR_PAGINA);
    const ids = [...primera.filas, ...segunda.filas].map((f: { id: string }) => f.id);
    expect(new Set(ids).size).toBe(TOTAL);
    expect((await pedir(`${ruta}pagina=9`).expect(200)).body).toMatchObject({
      filas: [],
      total: TOTAL,
    });
    await pedir(`${ruta}pagina=0`).expect(400);
  });

  it('el total cuenta solo lo que coincide con el filtro', async () => {
    const cliente = await pedir('/clientes/lista?q=Cliente 07').expect(200);
    expect(cliente.body).toMatchObject({ total: 1 });
    const placa = await pedir(
      '/ordenes/entregadas?desde=2026-01-01&hasta=2026-01-31&placa=ab1',
    ).expect(200);
    expect(placa.body.total).toBe(serie.filter((i) => i % 2 === 1).length);
    expect((await pedir('/inventario/repuestos/lista?q=S-05').expect(200)).body.total).toBe(1);
    expect((await pedir('/cotizaciones?estado=RECHAZADA').expect(200)).body.total).toBe(0);
  });

  it('las listas nuevas respetan los permisos de las que ya había', async () => {
    await pedir('/clientes/lista', mecanico).expect(403);
    await pedir('/clientes/lista?archivados=1', recepcion).expect(403);
    await pedir('/clientes/lista?archivados=1').expect(200);
    const { body } = await pedir('/inventario/repuestos/lista', mecanico).expect(200);
    expect(body.filas[0].costoPromedio).toBeNull();
    await conTaller(app.getHttpServer()).get('/clientes/lista').expect(401);
    await conTaller(app.getHttpServer()).get('/inventario/repuestos/lista').expect(401);
  });
});
