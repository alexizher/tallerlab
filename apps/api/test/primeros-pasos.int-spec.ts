import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PASOS_TALLER } from '@tallerlab/contracts';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba, type TallerDePrueba } from './apoyo/taller-de-prueba.js';

const horario = Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '08:00', cierra: '18:00' }));
const cerrado = Array.from({ length: 7 }, (_, dia) => ({ dia, cerrado: true }));

describe('Primeros pasos de un taller (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let nuevo: TallerDePrueba;
  let vecino: TallerDePrueba;
  const http = (t: TallerDePrueba) => conTaller(app.getHttpServer(), t.slug);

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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, bahia, paquete_servicio, configuracion_taller, auditoria, outbox CASCADE`;
    nuevo = await crearTallerDePrueba(prisma, 'pasos-nuevo');
    vecino = await crearTallerDePrueba(prisma, 'pasos-vecino');
    // El apoyo crea un equipo completo; un taller nuevo solo tiene a quien lo registró.
    await prisma.membresia.deleteMany({
      where: { tallerId: nuevo.tallerId, rol: { not: 'ADMIN' } },
    });
  });

  const leer = async (t = nuevo) =>
    (
      await http(t)
        .get('/configuracion/primeros-pasos')
        .set('Authorization', t.admin.token)
        .expect(200)
    ).body;
  const comoAdmin = (metodo: 'post' | 'patch', ruta: string, cuerpo: object) =>
    http(nuevo)[metodo](ruta).set('Authorization', nuevo.admin.token).send(cuerpo);

  async function ordenDe(t: TallerDePrueba, placa: string, enlaceHash: string | null = null) {
    const usuario = await prisma.usuario.create({
      data: { email: `${placa}@cliente.example` },
    });
    const cliente = await prisma.cliente.create({
      data: {
        tallerId: t.tallerId,
        usuarioId: usuario.id,
        nombre: 'Don Jorge',
        aceptaTratamientoDatosEn: new Date(),
      },
    });
    const moto = await prisma.moto.create({
      data: {
        tallerId: t.tallerId,
        clienteId: cliente.id,
        placa,
        marca: 'Nativa',
        modelo: 'NB 110',
        cilindraje: 110,
        kmActual: 100,
        kmActualEn: new Date(),
        enlaceHash,
      },
    });
    await prisma.orden.create({
      data: {
        tallerId: t.tallerId,
        numero: 1,
        motoId: moto.id,
        estado: 'RECIBIDA',
        kmIngreso: 100,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
      },
    });
    return { motoId: moto.id, clienteId: cliente.id };
  }

  it('un taller recién creado no tiene ningún paso hecho, aunque el vecino sí', async () => {
    await ordenDe(vecino, 'VEC12A', 'hash-vecino');

    expect(await leer()).toEqual({ hechos: [], omitidos: [], vehiculo: null });
    expect((await leer(vecino)).hechos).toEqual(['MOTO', 'ENLACE', 'EQUIPO']);
  });

  it('recibir un vehículo marca el primer paso y deja listo el enlace para su dueño', async () => {
    const { motoId, clienteId } = await ordenDe(nuevo, 'NUE12A');

    expect(await leer()).toEqual({
      hechos: ['MOTO'],
      omitidos: [],
      vehiculo: { motoId, placa: 'NUE12A', clienteId },
    });
    await comoAdmin('post', `/motos/${motoId}/enlace`, {}).expect(200);
    expect((await leer()).hechos).toEqual(['MOTO', 'ENLACE']);
  });

  it('el horario cuenta cuando abre algún día y hay un puesto activo', async () => {
    const recibe = async () =>
      (await http(nuevo).get('/configuracion/vitrina').expect(200)).body.recibeReservas;

    await comoAdmin('patch', '/configuracion', { horario }).expect(200);
    expect((await leer()).hechos).toEqual([]);
    expect(await recibe()).toBe(false);

    await comoAdmin('post', '/bahias', { nombre: 'Puesto 1' }).expect(201);
    expect((await leer()).hechos).toEqual(['HORARIO']);
    expect(await recibe()).toBe(true);

    await comoAdmin('patch', '/configuracion', { horario: cerrado }).expect(200);
    expect((await leer()).hechos).toEqual([]);
    expect(await recibe()).toBe(false);
  });

  it('servicios, pago y equipo se marcan con lo que el taller guarda', async () => {
    await comoAdmin('post', '/paquetes', {
      nombre: 'Cambio de aceite',
      precioManoObra: 20000,
      minutosEstimados: 30,
    }).expect(201);
    await comoAdmin('patch', '/configuracion', { llaveBreb: '3001234567' }).expect(200);
    await comoAdmin('post', '/usuarios/personal', {
      nombre: 'Otro Mecánico',
      email: 'otro@pasos.example',
      rol: 'MECANICO',
    }).expect(201);

    expect((await leer()).hechos).toEqual(['SERVICIOS', 'PAGO', 'EQUIPO']);
    const { body } = await http(nuevo).get('/configuracion/vitrina').expect(200);
    expect(body.recibeBreb).toBe(true);
  });

  it('omitir suma pasos, y uno omitido que después se hace sale como hecho', async () => {
    await comoAdmin('post', '/configuracion/primeros-pasos/omitir', { pasos: ['EQUIPO'] }).expect(
      200,
    );
    const { body } = await comoAdmin('post', '/configuracion/primeros-pasos/omitir', {
      pasos: ['PAGO', 'EQUIPO'],
    }).expect(200);
    expect(body.omitidos).toEqual(['PAGO', 'EQUIPO']);

    await comoAdmin('patch', '/configuracion', { llaveBreb: '3001234567' }).expect(200);
    expect(await leer()).toMatchObject({ hechos: ['PAGO'], omitidos: ['EQUIPO'] });
    expect((await leer(vecino)).omitidos).toEqual([]);
  });

  it('solo la administración los ve o los omite', async () => {
    const mecanico = vecino.mecanico.token;
    await http(vecino)
      .get('/configuracion/primeros-pasos')
      .set('Authorization', mecanico)
      .expect(403);
    await http(vecino)
      .post('/configuracion/primeros-pasos/omitir')
      .set('Authorization', mecanico)
      .send({ pasos: [...PASOS_TALLER] })
      .expect(403);
    await http(vecino).get('/configuracion/primeros-pasos').expect(401);
  });
});
