import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage, type ThrottlerStorageService } from '@nestjs/throttler';
import type { Rol, RolMembresia } from '@tallerlab/contracts';
import sharp from 'sharp';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { conTaller, crearTallerDePrueba, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

interface Persona {
  id: string;
  token: string;
}

describe('Fotos de la pieza retirada y la nueva (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const almacen = new AlmacenEnMemoria();
  let imagen: Buffer;
  let ordenId: string;
  let lineaId: string;
  let manoObraId: string;
  let ana: Persona;
  let beto: Persona;
  let meca: Persona;
  let recepcion: Persona;
  let admin: Persona;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ALMACEN)
      .useValue(almacen)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    tokens = app.get(TokenAcceso);
    imagen = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#555' } })
      .png()
      .toBuffer();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  async function usuario(rol: Rol, email: string): Promise<Persona> {
    const u = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: email, aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return { id: u.id, token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}` };
  }

  async function crearOrden(motoId: string): Promise<string> {
    const linea = { tallerId, cantidad: 1, precioUnitario: 40000 };
    const orden = await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'EN_REPARACION',
        mecanicoId: meca.id,
        kmIngreso: 1000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        total: 80000,
        lineas: {
          create: [
            { ...linea, tipo: 'REPUESTO', descripcion: 'Kit de arrastre', origen: 'ADICIONAL' },
            { ...linea, tipo: 'MANO_OBRA', descripcion: 'General', origen: 'PAQUETE' },
          ],
        },
      },
    });
    return orden.id;
  }

  beforeEach(async () => {
    almacen.archivos.clear();
    // Subir fotos tiene un cupo por minuto: cada prueba empieza con el cupo lleno.
    const limite = app.get<ThrottlerStorageService>(ThrottlerStorage, { strict: false });
    limite.storage.clear();
    (limite as unknown as { hitExpirations: Map<string, unknown> }).hitExpirations.clear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, repuesto, outbox, auditoria CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    beto = await usuario('CLIENTE', 'beto@correo.example');
    meca = await usuario('MECANICO', 'meca@taller.example');
    recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    admin = await usuario('ADMIN', 'admin@taller.example');
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });
    const moto = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa: 'ABC12D',
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2023,
        cilindraje: 155,
        kmActual: 1000,
        kmActualEn: new Date(),
      },
    });
    ordenId = await crearOrden(moto.id);
    const lineas = await prisma.lineaOrden.findMany({ where: { ordenId } });
    lineaId = lineas.find((l) => l.tipo === 'REPUESTO')!.id;
    manoObraId = lineas.find((l) => l.tipo === 'MANO_OBRA')!.id;
  });

  const http = () => conTaller(app.getHttpServer());
  const ruta = (momento: string, linea = lineaId, orden = ordenId) =>
    `/ordenes/${orden}/repuestos/${linea}/fotos/${momento}`;
  const subir = (momento: string, quien = meca, linea = lineaId, orden = ordenId) =>
    http()
      .put(ruta(momento, linea, orden))
      .set('Authorization', quien.token)
      .attach('foto', imagen, { filename: 'pieza.png', contentType: 'image/png' });
  const ver = (donde: string, quien: Persona) =>
    http().get(donde).set('Authorization', quien.token);
  const listar = (quien: Persona) => ver(`/ordenes/${ordenId}/repuestos/fotos`, quien);

  it('el mecánico sube las dos y el dueño las ve en su orden', async () => {
    expect((await listar(ana).expect(200)).body).toEqual([
      { ordenId, lineaId, descripcion: 'Kit de arrastre', fotos: [] },
    ]);

    await subir('NUEVA').expect(204);
    await subir('RETIRADA').expect(204);

    const { body } = await listar(ana).expect(200);
    expect(body[0].fotos.map((f: { momento: string }) => f.momento)).toEqual(['RETIRADA', 'NUEVA']);
    await ver(ruta('NUEVA'), ana).expect(200).expect('Content-Type', 'image/webp');
  });

  it('reemplazar una foto borra el archivo anterior y deja rastro', async () => {
    await subir('NUEVA').expect(204);
    const [antes] = almacen.archivos.keys();
    const version = (await listar(meca)).body[0].fotos[0].version;

    await subir('NUEVA').expect(204);

    expect([...almacen.archivos.keys()]).toHaveLength(1);
    expect(almacen.archivos.has(antes!)).toBe(false);
    expect((await listar(meca)).body[0].fotos[0].version).not.toBe(version);
    const rastro = await prisma.auditoria.findMany({ where: { entidadId: lineaId } });
    expect(rastro.map((r) => r.accion).sort()).toEqual([
      'CAMBIAR_FOTO_INSTALACION',
      'SUBIR_FOTO_INSTALACION',
    ]);
  });

  it('dos subidas a la vez dejan una sola foto y un solo archivo', async () => {
    const respuestas = await Promise.all([subir('NUEVA'), subir('NUEVA', admin)]);

    expect(respuestas.map((r) => r.status)).toEqual([204, 204]);
    expect(await prisma.fotoInstalacion.count()).toBe(1);
    expect(almacen.archivos.size).toBe(1);
  });

  it('al entregar quedan fijas y salen en el historial del cliente', async () => {
    await subir('RETIRADA').expect(204);
    const { version } = await prisma.orden.update({
      where: { id: ordenId },
      data: { estado: 'PAGADA' },
    });
    await http()
      .post(`/ordenes/${ordenId}/entrega`)
      .set('Authorization', recepcion.token)
      .field('version', String(version))
      .attach('firma', imagen, 'firma.png')
      .expect(201);
    const archivos = [...almacen.archivos.keys()].filter((k) => k.includes('/instalacion/'));

    await subir('RETIRADA').expect(409);
    await subir('NUEVA', admin).expect(409);

    expect([...almacen.archivos.keys()].filter((k) => k.includes('/instalacion/'))).toEqual(
      archivos,
    );
    const { body } = await ver('/clientes/yo/historial', ana).expect(200);
    expect(body.repuestosInstalados[0].instalacion).toEqual({
      ordenId,
      lineaId,
      descripcion: 'Kit de arrastre',
      fotos: [{ momento: 'RETIRADA', version: expect.any(String) }],
    });
  });

  it('solo suben el admin y el mecánico de la orden, y solo la ve su dueño', async () => {
    const otro = await usuario('MECANICO', 'otro@taller.example');
    await subir('NUEVA', ana).expect(403);
    await subir('NUEVA', recepcion).expect(403);
    await subir('NUEVA', otro).expect(403);
    await subir('NUEVA', admin).expect(204);

    await listar(beto).expect(403);
    await ver(ruta('NUEVA'), beto).expect(403);
    await ver(ruta('RETIRADA'), ana).expect(404);
  });

  it('rechaza mano de obra, líneas de otra orden, momentos raros y archivos que no son imagen', async () => {
    const { motoId } = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
    const otraOrden = await crearOrden(motoId);

    await subir('NUEVA', meca, manoObraId).expect(404);
    await subir('NUEVA', meca, lineaId, otraOrden).expect(404);
    await subir('OTRA').expect(400);
    await http().put(ruta('NUEVA')).set('Authorization', meca.token).expect(400);
    await http()
      .put(ruta('NUEVA'))
      .set('Authorization', meca.token)
      .attach('foto', Buffer.from('no soy una imagen'), 'pieza.png')
      .expect(400);
    await subir('NUEVA').expect(204);
    await ver(ruta('NUEVA', lineaId, otraOrden), ana).expect(404);
    expect(almacen.archivos.size).toBe(1);
  });

  it('otro taller no ve ni sube fotos de esta orden', async () => {
    await subir('NUEVA').expect(204);
    const ajeno = await crearTallerDePrueba(prisma, 'taller-ajeno-fotos');
    const { token } = ajeno.admin;
    const desdeAjeno = () => conTaller(app.getHttpServer(), ajeno.slug);

    await desdeAjeno().get(ruta('NUEVA')).set('Authorization', token).expect(404);
    await desdeAjeno()
      .put(ruta('NUEVA'))
      .set('Authorization', token)
      .attach('foto', imagen, 'pieza.png')
      .expect(404);
  });

  it('quitar el repuesto de la orden borra también sus fotos', async () => {
    const propuesta = await prisma.propuestaRepuesto.create({
      data: {
        tallerId,
        ordenId,
        descripcion: 'Kit de arrastre',
        cantidad: 1,
        precioUnitario: 40000,
        motivo: 'Gastado',
        estado: 'APROBADA',
      },
    });
    await prisma.lineaOrden.update({
      where: { id: lineaId },
      data: { propuestaId: propuesta.id },
    });
    await subir('NUEVA').expect(204);

    await http()
      .delete(`/propuestas/${propuesta.id}`)
      .set('Authorization', admin.token)
      .expect(204);

    expect(await prisma.fotoInstalacion.count()).toBe(0);
    expect(almacen.archivos.size).toBe(0);
  });

  it('reenviar una propuesta aprobada quita la línea y sus fotos', async () => {
    const propuesta = await prisma.propuestaRepuesto.create({
      data: {
        tallerId,
        ordenId,
        descripcion: 'Kit de arrastre',
        cantidad: 1,
        precioUnitario: 40000,
        motivo: 'Gastado',
        estado: 'APROBADA',
      },
    });
    await prisma.lineaOrden.update({
      where: { id: lineaId },
      data: { propuestaId: propuesta.id },
    });
    await subir('NUEVA').expect(204);

    await http()
      .patch(`/propuestas/${propuesta.id}`)
      .set('Authorization', admin.token)
      .send({
        descripcion: 'Kit de arrastre',
        cantidad: 1,
        precioUnitario: 90000,
        motivo: 'Gastado',
      })
      .expect(204);

    expect(almacen.archivos.size).toBe(0);
  });
});
