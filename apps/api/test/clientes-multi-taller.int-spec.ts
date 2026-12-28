import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  conTaller,
  crearTallerDePrueba,
  firmarToken,
  type TallerDePrueba,
} from './apoyo/taller-de-prueba.js';

describe('Clientes por taller con cuenta compartida (integración)', () => {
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
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, pago, auditoria, outbox CASCADE`;
    a = await crearTallerDePrueba(prisma, 'taller-a');
    b = await crearTallerDePrueba(prisma, 'taller-b');
  });

  const registro = (email: string) => ({
    email,
    nombre: 'Marta Ríos',
    aceptaTratamientoDatos: true,
  });

  it('registrar en el taller B un correo que ya es cliente de A reutiliza la cuenta y responde igual que un correo nuevo', async () => {
    await enA().post('/auth/registro').send(registro('marta@correo.example')).expect(201);
    const cuenta = await prisma.usuario.findUniqueOrThrow({
      where: { email: 'marta@correo.example' },
    });

    const existente = await enB().post('/auth/registro').send(registro('marta@correo.example'));
    const nuevo = await enB().post('/auth/registro').send(registro('otra@correo.example'));

    expect(existente.status).toBe(nuevo.status);
    expect(Object.keys(existente.body).sort()).toEqual(Object.keys(nuevo.body).sort());
    expect(typeof existente.body.usuarioId).toBe(typeof nuevo.body.usuarioId);
    expect(await prisma.usuario.count({ where: { email: 'marta@correo.example' } })).toBe(1);
    const fichas = await prisma.cliente.findMany({ where: { usuarioId: cuenta.id } });
    expect(fichas.map((f) => f.tallerId).sort()).toEqual([a.tallerId, b.tallerId].sort());
    // Con la ficha de B ya puede entrar al taller B.
    await enB().post('/auth/registro').send(registro('marta@correo.example')).expect(409);
  });

  it('en el mostrador, un correo que ya tiene cuenta suma solo la ficha del taller y responde igual', async () => {
    await enA().post('/auth/registro').send(registro('marta@correo.example')).expect(201);
    const crear = (email: string, telefono: string) =>
      enB()
        .post('/clientes')
        .set('Authorization', b.recepcion.token)
        .send({ email, nombre: 'Marta Ríos', telefono, aceptaTratamientoDatos: true });

    const existente = await crear('marta@correo.example', '3001112222');
    const nuevo = await crear('otra@correo.example', '3003334444');

    expect(existente.status).toBe(201);
    expect(nuevo.status).toBe(201);
    expect(Object.keys(existente.body).sort()).toEqual(Object.keys(nuevo.body).sort());
    expect(await prisma.usuario.count({ where: { email: 'marta@correo.example' } })).toBe(1);
    await crear('marta@correo.example', '3005556666').expect(409);
  });

  it('un cliente de dos talleres ve en cada subdominio solo sus motos y órdenes de ese taller', async () => {
    const usuario = await prisma.usuario.create({ data: { email: 'doble@correo.example' } });
    const motoEn = async (taller: TallerDePrueba, placa: string, numero: number) => {
      const cliente = await prisma.cliente.create({
        data: {
          tallerId: taller.tallerId,
          usuarioId: usuario.id,
          nombre: 'Doble',
          aceptaTratamientoDatosEn: new Date(),
        },
      });
      const moto = await prisma.moto.create({
        data: {
          tallerId: taller.tallerId,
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
      await prisma.orden.create({
        data: {
          tallerId: taller.tallerId,
          numero,
          motoId: moto.id,
          estado: 'ENTREGADA',
          kmIngreso: 1,
          gasolinaIngreso: 50,
          firmaIngresoKey: 'f',
          total: 1000,
        },
      });
    };
    await motoEn(a, 'AAA11A', 1);
    await motoEn(b, 'BBB22B', 1);
    const token = (taller: TallerDePrueba) =>
      firmarToken({ id: usuario.id, rol: 'CLIENTE', tallerId: taller.tallerId });

    const motosA = await enA()
      .get('/motos')
      .set('Authorization', await token(a))
      .expect(200);
    const motosB = await enB()
      .get('/motos')
      .set('Authorization', await token(b))
      .expect(200);
    expect(motosA.body.map((m: { placa: string }) => m.placa)).toEqual(['AAA11A']);
    expect(motosB.body.map((m: { placa: string }) => m.placa)).toEqual(['BBB22B']);

    const historialA = await enA()
      .get('/clientes/yo/historial')
      .set('Authorization', await token(a))
      .expect(200);
    const historialB = await enB()
      .get('/clientes/yo/historial')
      .set('Authorization', await token(b))
      .expect(200);
    expect(historialA.body.ordenes.map((o: { placa: string }) => o.placa)).toEqual(['AAA11A']);
    expect(historialB.body.ordenes.map((o: { placa: string }) => o.placa)).toEqual(['BBB22B']);
  });

  it('un taller no puede cambiar el correo de la cuenta del cliente', async () => {
    const { clienteId } = a.cliente;
    await enA()
      .patch(`/clientes/${clienteId}`)
      .set('Authorization', a.admin.token)
      .send({ email: 'nuevo@correo.example' })
      .expect(403);
    await enA()
      .patch(`/clientes/${clienteId}`)
      .set('Authorization', a.recepcion.token)
      .send({ email: null })
      .expect(403);
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id: a.cliente.id } })).email).toBe(
      'cliente@taller-a.example',
    );
    // Los demás datos de la ficha sí los corrige el taller.
    await enA()
      .patch(`/clientes/${clienteId}`)
      .set('Authorization', a.recepcion.token)
      .send({ nombre: 'Nombre corregido' })
      .expect(200);
  });

  it('el mismo teléfono en dos talleres no enlaza cuentas', async () => {
    const crear = (taller: TallerDePrueba, http: typeof enA, email: string) =>
      http()
        .post('/clientes')
        .set('Authorization', taller.recepcion.token)
        .send({ email, nombre: 'Pedro', telefono: '3001234567', aceptaTratamientoDatos: true });

    const enTallerA = await crear(a, enA, 'pedro.a@correo.example').expect(201);
    const enTallerB = await crear(b, enB, 'pedro.b@correo.example').expect(201);

    expect(enTallerA.body.id).not.toBe(enTallerB.body.id);
    const fichas = await prisma.cliente.findMany({ where: { nombre: 'Pedro' } });
    expect(new Set(fichas.map((f) => f.usuarioId)).size).toBe(2);
    // Dentro del mismo taller el celular sigue siendo único.
    await crear(a, enA, 'pedro.c@correo.example').expect(409);
  });

  it('el directorio y la ficha de un taller no muestran clientes de otro', async () => {
    const enTallerA = await enA()
      .post('/clientes')
      .set('Authorization', a.recepcion.token)
      .send({ nombre: 'Solo de A', telefono: '3001234567', aceptaTratamientoDatos: true })
      .expect(201);

    const listaB = await enB()
      .get('/clientes?q=Solo')
      .set('Authorization', b.recepcion.token)
      .expect(200);
    expect(listaB.body).toEqual([]);
    await enB()
      .get(`/clientes/${enTallerA.body.id}`)
      .set('Authorization', b.recepcion.token)
      .expect(404);
  });
});
