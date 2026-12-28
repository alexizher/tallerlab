import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import sharp from 'sharp';
import type { RolMembresia } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ALMACEN } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { OutboxDispatcher } from '../src/shared/outbox/outbox.dispatcher.js';
import { AlmacenEnMemoria } from './almacen-memoria.js';
import { enlaceDePrueba } from './apoyo/enlace-de-prueba.js';
import { conTaller, numeroOrden, tallerId } from './apoyo/taller-de-prueba.js';

describe('Recepción de la moto (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const almacen = new AlmacenEnMemoria();
  let firma: Buffer;
  let fotoConGps: Buffer;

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
    firma = await sharp({
      create: { width: 600, height: 200, channels: 4, background: '#ffffff00' },
    })
      .png()
      .toBuffer();
    fotoConGps = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#a33' },
    })
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '6/1 15/1 0/1' } })
      .toBuffer();
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  let motoId: string;
  let paqueteId: string;
  let reservaId: string;
  let ana: { id: string; token: string };
  let recepcion: string;

  beforeEach(async () => {
    almacen.archivos.clear();
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, orden, paquete_servicio, bahia, repuesto, outbox, evento_procesado CASCADE`;
    ana = await usuario('CLIENTE', 'ana@correo.example');
    recepcion = (await usuario('RECEPCION', 'recepcion@taller.example')).token;
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });
    motoId = (
      await prisma.moto.create({
        data: {
          tallerId,
          clienteId: cliente.id,
          placa: 'ABC12D',
          marca: 'Kuntur',
          modelo: 'KMAX',
          anio: 2023,
          cilindraje: 155,
          kmActual: 12000,
          kmActualEn: new Date('2026-01-01'),
        },
      })
    ).id;
    const aceite = await prisma.repuesto.create({
      data: { tallerId, sku: 'ACE', nombre: 'Aceite 20W50', precioVenta: 38000 },
    });
    paqueteId = (
      await prisma.paqueteServicio.create({
        data: {
          tallerId,
          nombre: 'Mantenimiento general',
          precioManoObra: 80000,
          minutosEstimados: 90,
          repuestos: { create: [{ tallerId, repuestoId: aceite.id, cantidad: 1 }] },
        },
      })
    ).id;
    const bahia = await prisma.bahia.create({ data: { tallerId, nombre: 'Bahía 1' } });
    reservaId = (
      await prisma.reserva.create({
        data: {
          tallerId,
          motoId,
          paqueteId,
          bahiaId: bahia.id,
          inicio: new Date('2030-01-07T14:00:00Z'),
          fin: new Date('2030-01-07T15:30:00Z'),
        },
      })
    ).id;
  });

  async function usuario(rol: Rol, email: string) {
    const u = await prisma.usuario.create({
      data: {
        email,
        ...(rol === 'CLIENTE'
          ? {
              clientes: {
                create: { tallerId, nombre: 'Ana', aceptaTratamientoDatosEn: new Date() },
              },
            }
          : { membresias: { create: { tallerId, rol: rol as RolMembresia } } }),
      },
    });
    return { id: u.id, token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}` };
  }

  const http = () => conTaller(app.getHttpServer());

  const checklist = [
    { item: 'Carenaje', estado: 'DANO', nota: 'Rayón lado izquierdo' },
    { item: 'Espejos', estado: 'BIEN' },
    { item: 'Luces', estado: 'BIEN' },
  ];

  function recibir(datos: Record<string, unknown>, conFotos = true, token = recepcion) {
    const peticion = http()
      .post('/ordenes/recepcion')
      .set('Authorization', token)
      .field(
        'datos',
        JSON.stringify({ motoId, reservaId, kmIngreso: 12400, gasolina: 50, checklist, ...datos }),
      )
      .attach('firma', firma, { filename: 'firma.png', contentType: 'image/png' });
    return conFotos
      ? peticion.attach('foto_0', fotoConGps, { filename: 'rayon.jpg', contentType: 'image/jpeg' })
      : peticion;
  }

  it('crea la orden desde la reserva con líneas del paquete, checklist y firma', async () => {
    const res = await recibir({}).expect(201);

    expect(res.body).toEqual({ id: expect.any(String), numero: expect.any(Number) });
    const orden = await http()
      .get(`/ordenes/${res.body.id}`)
      .set('Authorization', recepcion)
      .expect(200);
    expect(orden.body).toMatchObject({
      estado: 'RECIBIDA',
      placa: 'ABC12D',
      kmIngreso: 12400,
      gasolina: 50,
      total: 118000,
      lineas: [
        { tipo: 'MANO_OBRA', descripcion: 'Mantenimiento general', precioUnitario: 80000 },
        { tipo: 'REPUESTO', descripcion: 'Aceite 20W50', precioUnitario: 38000 },
      ],
      checklist: [
        { item: 'Carenaje', estado: 'DANO', nota: 'Rayón lado izquierdo', tieneFoto: true },
        { item: 'Espejos', estado: 'BIEN', nota: null, tieneFoto: false },
        { item: 'Luces', estado: 'BIEN', nota: null, tieneFoto: false },
      ],
    });
  });

  it('abrir una orden renueva el enlace de la moto a 90 días', async () => {
    const dias = (fecha: Date) => (fecha.getTime() - Date.now()) / 86_400_000;
    await prisma.moto.update({
      where: { id: motoId },
      data: enlaceDePrueba('a'.repeat(32), new Date(Date.now() + 2 * 86_400_000)),
    });

    await recibir({}).expect(201);

    const renovada = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    expect(dias(renovada.enlaceVenceEn!)).toBeGreaterThan(89.9);
    expect(dias(renovada.enlaceVenceEn!)).toBeLessThanOrEqual(90);
  });

  it('abrir una orden en una moto sin enlace no le crea uno', async () => {
    await recibir({}).expect(201);

    const moto = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    expect(moto.enlaceHash).toBeNull();
    expect(moto.enlaceVenceEn).toBeNull();
  });

  it('guarda las fotos reducidas y sin ubicación GPS', async () => {
    const { body } = await recibir({}).expect(201);

    const foto = almacen.archivos.get(`ordenes/${body.id}/ingreso/punto-0.webp`);
    expect(foto?.contentType).toBe('image/webp');
    const meta = await sharp(foto!.bytes).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 1600 });
    expect(meta.exif).toBeUndefined();
    expect(almacen.archivos.has(`ordenes/${body.id}/ingreso/firma.png`)).toBe(true);
  });

  it('al despachar el evento, la reserva queda cumplida y la moto con el km nuevo', async () => {
    await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'ENTREGADA',
        kmIngreso: 12000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'anterior',
        creadaEn: new Date(Date.now() - 10 * 86400000),
      },
    });
    await recibir({}).expect(201);

    await app.get(OutboxDispatcher).dispatchBatch();

    expect((await prisma.reserva.findUniqueOrThrow({ where: { id: reservaId } })).estado).toBe(
      'CUMPLIDA',
    );
    const moto = await prisma.moto.findUniqueOrThrow({ where: { id: motoId } });
    expect(moto.kmActual).toBe(12400);
    expect(moto.kmActualEn.getTime()).toBeGreaterThan(new Date('2026-01-01').getTime());
    // Dos visitas separadas por diez días: 400 km / 10 días.
    expect(Number(moto.kmDiario)).toBeCloseTo(40, 1);
  });

  it('dos visitas medidas prevalecen sobre el dato manual del cliente', async () => {
    await prisma.orden.create({
      data: {
        tallerId,
        numero: numeroOrden(),
        motoId,
        estado: 'ENTREGADA',
        kmIngreso: 12000,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'anterior',
        creadaEn: new Date(Date.now() - 10 * 86400000),
      },
    });
    await recibir({}).expect(201);
    await app.get(OutboxDispatcher).dispatchBatch();
    const res = await http()
      .patch(`/motos/${motoId}`)
      .set('Authorization', ana.token)
      .send({ kmDiario: 999 })
      .expect(200);
    expect(res.body.kmDiario).toBeCloseTo(40, 1);
  });

  it('recibe una moto sin reserva con el servicio escogido', async () => {
    const res = await recibir({ reservaId: undefined, paqueteId }).expect(201);

    const orden = await prisma.orden.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(orden.reservaId).toBeNull();
  });

  it('exige foto de cada daño, firma y km que no retroceda', async () => {
    await recibir({}, false)
      .expect(400)
      .expect((r) => expect(r.body.message).toBe('Cada daño necesita su foto'));
    await recibir({ kmIngreso: 11000 })
      .expect(400)
      .expect((r) =>
        expect(r.body.message).toBe('El kilometraje no puede ser menor al último registrado'),
      );
    await http()
      .post('/ordenes/recepcion')
      .set('Authorization', recepcion)
      .field(
        'datos',
        JSON.stringify({
          motoId,
          reservaId,
          kmIngreso: 12400,
          gasolina: 50,
          checklist: [{ item: 'Luces', estado: 'BIEN' }],
        }),
      )
      .expect(400)
      .expect((r) => expect(r.body.message).toBe('Falta la firma del cliente'));
    await recibir({ gasolina: 33 }).expect(400);
    await prisma.moto.update({
      where: { id: motoId },
      data: { motor: 'ELECTRICO', cilindraje: null },
    });
    await recibir({ gasolina: 101 }).expect(400);
    await prisma.moto.update({
      where: { id: motoId },
      data: { motor: 'GASOLINA', cilindraje: 155 },
    });
    await http()
      .post('/ordenes/recepcion')
      .set('Authorization', recepcion)
      .field('datos', '{no es json')
      .expect(400);
  });

  it('rechaza una reserva ya usada o de otra moto, y fotos que no son imagen', async () => {
    await recibir({}).expect(201);
    await recibir({}).expect(409);
    await http()
      .post('/ordenes/recepcion')
      .set('Authorization', recepcion)
      .field(
        'datos',
        JSON.stringify({ motoId, paqueteId, kmIngreso: 12400, gasolina: 50, checklist }),
      )
      .attach('firma', firma, { filename: 'f.png', contentType: 'image/png' })
      .attach('foto_0', Buffer.from('MZ ejecutable'), {
        filename: 'x.jpg',
        contentType: 'image/jpeg',
      })
      .expect(400);
  });

  it('dos envíos simultáneos de la misma recepción crean una sola orden', async () => {
    const respuestas = await Promise.all([recibir({}), recibir({})]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.orden.count()).toBe(1);
  });

  it('el mecánico y el cliente no reciben motos', async () => {
    const meca = await usuario('MECANICO', 'meca@taller.example');
    await recibir({}, true, meca.token).expect(403);
    await recibir({}, true, ana.token).expect(403);
  });

  it('el dueño ve su orden y su firma; otro cliente no', async () => {
    const { body } = await recibir({}).expect(201);
    const beto = await usuario('CLIENTE', 'beto@correo.example');

    await http().get(`/ordenes/${body.id}`).set('Authorization', ana.token).expect(200);
    await http()
      .get(`/ordenes/${body.id}/firma`)
      .set('Authorization', ana.token)
      .expect(200)
      .expect('Content-Type', 'image/png');
    await http()
      .get(`/ordenes/${body.id}/checklist/0/foto`)
      .set('Authorization', ana.token)
      .expect(200)
      .expect('Content-Type', 'image/webp');
    await http()
      .get(`/ordenes/${body.id}/checklist/1/foto`)
      .set('Authorization', ana.token)
      .expect(404);
    await http().get(`/ordenes/${body.id}`).set('Authorization', beto.token).expect(403);
    await http().get(`/ordenes/${body.id}/firma`).set('Authorization', beto.token).expect(403);
  });

  it('recepción busca la moto por placa', async () => {
    const res = await http()
      .get('/motos/buscar')
      .query({ placa: 'abc-12d' })
      .set('Authorization', recepcion)
      .expect(200);

    expect(res.body).toMatchObject({ id: motoId, placa: 'ABC12D', cliente: 'Ana' });
    await http()
      .get('/motos/buscar')
      .query({ placa: 'ZZZ99Z' })
      .set('Authorization', recepcion)
      .expect(404);
    await http()
      .get('/motos/buscar')
      .query({ placa: 'mala' })
      .set('Authorization', recepcion)
      .expect(400);
    await http()
      .get('/motos/buscar')
      .query({ placa: 'ABC12D' })
      .set('Authorization', ana.token)
      .expect(403);
  });
  it('recibe una moto por una falla, sin reserva ni paquete', async () => {
    const res = await recibir({
      reservaId: undefined,
      fallaReportada: 'Suena el motor y pierde fuerza en subida',
    }).expect(201);
    const orden = await http()
      .get(`/ordenes/${res.body.id}`)
      .set('Authorization', recepcion)
      .expect(200);
    expect(orden.body.fallaReportada).toBe('Suena el motor y pierde fuerza en subida');
    expect(orden.body.lineas).toEqual([]);
    expect(orden.body.total).toBe(0);
    expect(orden.body.estado).toBe('RECIBIDA');
    const tablero = await http().get('/ordenes').set('Authorization', recepcion).expect(200);
    expect(tablero.body[0].servicio).toBe('Falla: Suena el motor y pierde fuerza en subida');
  });

  it('una reserva de revisión (sin paquete) entra sin líneas, con lo que reportó el cliente', async () => {
    await prisma.reserva.update({
      where: { id: reservaId },
      data: { paqueteId: null, motivo: 'Frena duro' },
    });
    const res = await recibir({ fallaReportada: 'Frena duro y chilla' }).expect(201);
    const orden = await http()
      .get(`/ordenes/${res.body.id}`)
      .set('Authorization', recepcion)
      .expect(200);
    expect(orden.body.lineas).toEqual([]);
    expect(orden.body.fallaReportada).toBe('Frena duro y chilla');
  });

  it('recibir con medio previsto lo guarda', async () => {
    const res = await recibir({ medioPrevisto: 'BREB' }).expect(201);

    const orden = await prisma.orden.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(orden.medioPrevisto).toBe('BREB');
    expect(await prisma.pago.count({ where: { ordenId: res.body.id } })).toBe(0);
  });

  it('recibir con anticipo en efectivo crea el pago de abono', async () => {
    const res = await recibir({ anticipo: { valor: 50000, metodo: 'EFECTIVO' } }).expect(201);

    const pagos = await prisma.pago.findMany({ where: { ordenId: res.body.id } });
    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({
      tipo: 'ABONO_RECEPCION',
      metodo: 'EFECTIVO',
      comprobanteKey: null,
      registradoPor: (
        await prisma.usuario.findUniqueOrThrow({ where: { email: 'recepcion@taller.example' } })
      ).id,
    });
    expect(Number(pagos[0]!.valor)).toBe(50000);
  });

  it('recibir con anticipo por transferencia no pide comprobante', async () => {
    const res = await recibir({ anticipo: { valor: 30000.5, metodo: 'BREB' } }).expect(201);

    const pago = await prisma.pago.findFirstOrThrow({ where: { ordenId: res.body.id } });
    expect(pago).toMatchObject({ tipo: 'ABONO_RECEPCION', metodo: 'BREB', comprobanteKey: null });
    expect(Number(pago.valor)).toBe(30000.5);
  });

  it.each([
    ['cero', 0],
    ['negativo', -1000],
    ['con tres decimales', 100.123],
  ])('un anticipo %s se rechaza y no crea orden ni pago', async (_nombre, valor) => {
    await recibir({ anticipo: { valor, metodo: 'EFECTIVO' } }).expect(400);
    expect(await prisma.orden.count()).toBe(0);
    expect(await prisma.pago.count()).toBe(0);
  });

  it('sin reserva, paquete ni falla no recibe la moto', async () => {
    await recibir({ reservaId: undefined }).expect(400);
  });

  it('el mecánico registra la falla como conocida del modelo y recepción la ve en otra moto igual', async () => {
    const mecanico = (await usuario('MECANICO', 'mecanico@taller.example')).token;
    const res = await recibir({ reservaId: undefined, fallaReportada: 'Motor golpea' }).expect(201);
    await http()
      .post('/fallas-conocidas')
      .set('Authorization', mecanico)
      .send({
        ordenId: res.body.id,
        descripcion: 'Cadenilla de distribución floja',
        solucion: 'Cambiar tensor',
      })
      .expect(201);
    const cliente = await prisma.cliente.findFirstOrThrow({ where: { usuarioId: ana.id } });
    const otra = await prisma.moto.create({
      data: {
        tallerId,
        clienteId: cliente.id,
        placa: 'XYZ98A',
        marca: 'KUNTUR',
        modelo: 'kmax',
        anio: 2024,
        cilindraje: 155,
        kmActual: 100,
        kmActualEn: new Date(),
      },
    });
    const fallas = await http()
      .get('/fallas-conocidas')
      .query({ motoId: otra.id })
      .set('Authorization', recepcion)
      .expect(200);
    expect(fallas.body).toEqual([
      expect.objectContaining({
        descripcion: 'Cadenilla de distribución floja',
        solucion: 'Cambiar tensor',
        veces: 1,
      }),
    ]);
    await http()
      .post('/fallas-conocidas')
      .set('Authorization', recepcion)
      .send({ ordenId: res.body.id, descripcion: 'Otra cosa' })
      .expect(403);
    await http()
      .get('/fallas-conocidas')
      .query({ motoId: otra.id })
      .set('Authorization', ana.token)
      .expect(403);
  });
});
