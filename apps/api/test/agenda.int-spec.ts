import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Rol } from '@tallerlab/contracts';
import type { RolMembresia } from '@tallerlab/contracts';
import { ContextoTaller } from '../src/shared/infrastructure/taller/contexto-taller.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { CrearReserva } from '../src/modules/agenda/application/crear-reserva.js';
import { instanteColombia, RELOJ } from '../src/shared/domain/index.js';
import { TokenAcceso } from '../src/shared/infrastructure/auth/token-acceso.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, tallerId } from './apoyo/taller-de-prueba.js';

const LUNES = '2030-01-14';
const semana = [
  { dia: 0, cerrado: true },
  ...[1, 2, 3, 4, 5, 6].map((dia) => ({ dia, abre: '08:00', cierra: '12:00' })),
];

describe('Reservas (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let tokens: TokenAcceso;
  const reloj = { ahora: () => instanteColombia('2030-01-06', '12:00') };

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RELOJ)
      .useValue(reloj)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    tokens = app.get(TokenAcceso);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  let paqueteId: string;
  let bahias: string[];

  beforeEach(async () => {
    reloj.ahora = () => instanteColombia('2030-01-06', '12:00');
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, reserva, paquete_servicio, bahia, configuracion_taller, dia_cerrado, outbox CASCADE`;
    await prisma.configuracionTaller.create({
      data: { tallerId, nombre: 'Taller Ejemplo', horario: semana },
    });
    paqueteId = (
      await prisma.paqueteServicio.create({
        data: { tallerId, nombre: 'General', precioManoObra: 80000, minutosEstimados: 60 },
      })
    ).id;
    bahias = [
      (await prisma.bahia.create({ data: { tallerId, nombre: 'Bahía 1' } })).id,
      (await prisma.bahia.create({ data: { tallerId, nombre: 'Bahía 2' } })).id,
    ];
  });

  const http = () => conTaller(app.getHttpServer());
  const a = (hora: string, fecha = LUNES) => instanteColombia(fecha, hora).toISOString();

  async function usuario(rol: Rol, email: string) {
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
      include: { clientes: true },
    });
    return {
      id: u.id,
      clienteId: u.clientes[0]?.id,
      token: `Bearer ${await tokens.firmar({ id: u.id, rol, tallerId })}`,
    };
  }

  async function moto(clienteId: string, placa: string) {
    return prisma.moto.create({
      data: {
        tallerId,
        clienteId,
        placa,
        marca: 'Kuntur',
        modelo: 'KMAX',
        anio: 2024,
        cilindraje: 155,
        kmActual: 0,
        kmActualEn: new Date(),
      },
    });
  }

  async function reservar(token: string, motoId: string, inicio: string) {
    return http().post('/reservas').set('Authorization', token).send({ motoId, paqueteId, inicio });
  }

  it('dos reservas simultáneas por el último cupo: solo una queda', async () => {
    await prisma.bahia.update({ where: { id: bahias[1]! }, data: { activa: false } });
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const beto = await usuario('CLIENTE', 'beto@correo.example');
    const [m1, m2] = [await moto(ana.clienteId!, 'AAA11A'), await moto(beto.clienteId!, 'BBB22B')];
    const crear = app.get(CrearReserva);
    const inicio = new Date(a('09:00'));

    const resultados = await ContextoTaller.ejecutar(tallerId, () =>
      Promise.all([
        crear.ejecutar({
          actor: { id: ana.id, rol: 'CLIENTE', tallerId },
          motoId: m1.id,
          paqueteId,
          inicio,
        }),
        crear.ejecutar({
          actor: { id: beto.id, rol: 'CLIENTE', tallerId },
          motoId: m2.id,
          paqueteId,
          inicio,
        }),
      ]),
    );

    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.find((r) => !r.ok)).toEqual({ ok: false, error: 'SIN_CUPO' });
    expect(await prisma.reserva.count({ where: { estado: 'ACTIVA' } })).toBe(1);
  });

  it('con dos bahías caben dos motos a la misma hora y la tercera no', async () => {
    const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const motos = [
      await moto(ana.clienteId!, 'AAA11A'),
      await moto(ana.clienteId!, 'BBB22B'),
      await moto(ana.clienteId!, 'CCC33C'),
    ];

    await reservar(recepcion.token, motos[0]!.id, a('09:00')).then((r) =>
      expect(r.status).toBe(201),
    );
    await reservar(recepcion.token, motos[1]!.id, a('09:30')).then((r) =>
      expect(r.status).toBe(201),
    );
    const tercera = await reservar(recepcion.token, motos[2]!.id, a('09:00'));

    expect(tercera.status).toBe(409);
    const usadas = await prisma.reserva.findMany({ select: { bahiaId: true } });
    expect(new Set(usadas.map((r) => r.bahiaId)).size).toBe(2);
  });

  it('la disponibilidad descuenta las horas sin bahía libre', async () => {
    await prisma.bahia.update({ where: { id: bahias[1]! }, data: { activa: false } });
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const m = await moto(ana.clienteId!, 'AAA11A');
    await reservar(ana.token, m.id, a('09:00')).then((r) => expect(r.status).toBe(201));

    const res = await http()
      .get('/reservas/disponibilidad')
      .query({ paqueteId, fecha: LUNES })
      .set('Authorization', ana.token)
      .expect(200);

    expect(res.body.map((c: { inicio: string }) => c.inicio)).toEqual([
      a('08:00'),
      a('10:00'),
      a('10:30'),
      a('11:00'),
    ]);
    const domingo = await http()
      .get('/reservas/disponibilidad')
      .query({ paqueteId, fecha: '2030-01-06' })
      .set('Authorization', ana.token)
      .expect(200);
    expect(domingo.body).toEqual([]);
  });

  it('valida dueño, horario, anticipación y una sola reserva activa por moto', async () => {
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const beto = await usuario('CLIENTE', 'beto@correo.example');
    const m = await moto(ana.clienteId!, 'AAA11A');

    expect((await reservar(beto.token, m.id, a('09:00'))).status).toBe(403);
    expect((await reservar(ana.token, m.id, a('09:15'))).status).toBe(400);
    expect((await reservar(ana.token, m.id, a('11:30'))).status).toBe(400);
    reloj.ahora = () => instanteColombia(LUNES, '08:30');
    expect((await reservar(ana.token, m.id, a('09:00'))).body.message).toBe(
      'Reserva con al menos una hora de anticipación',
    );
    expect((await reservar(ana.token, m.id, a('10:00'))).status).toBe(201);
    expect((await reservar(ana.token, m.id, a('11:00'))).body.message).toBe(
      'Este vehículo ya tiene una reserva activa',
    );
  });

  it('guarda el evento ReservaCreada en el outbox con la reserva', async () => {
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const m = await moto(ana.clienteId!, 'AAA11A');

    const { body } = await reservar(ana.token, m.id, a('09:00'));

    const evento = await prisma.outbox.findFirstOrThrow();
    expect(evento).toMatchObject({ tipo: 'agenda.reserva_creada', agregadoId: body.id });
  });

  it('el cliente cancela y reprograma hasta 2 horas antes; recepción siempre', async () => {
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    const m = await moto(ana.clienteId!, 'AAA11A');
    const { body } = await reservar(ana.token, m.id, a('10:00'));

    await http()
      .patch(`/reservas/${body.id}`)
      .set('Authorization', ana.token)
      .send({ inicio: a('11:00') })
      .expect(204);
    reloj.ahora = () => instanteColombia(LUNES, '09:30');
    const tarde = await http()
      .post(`/reservas/${body.id}/cancelar`)
      .set('Authorization', ana.token)
      .expect(409);
    expect(tarde.body.message).toContain('2 horas antes');
    await http()
      .post(`/reservas/${body.id}/cancelar`)
      .set('Authorization', recepcion.token)
      .expect(204);

    const lista = await http()
      .get('/reservas')
      .query({ desde: LUNES, hasta: LUNES })
      .set('Authorization', ana.token)
      .expect(200);
    expect(lista.body).toEqual([
      expect.objectContaining({ placa: 'AAA11A', inicio: a('11:00'), estado: 'CANCELADA' }),
    ]);
    const tipos = (await prisma.outbox.findMany({ orderBy: { ocurridoEn: 'asc' } })).map(
      (e) => e.tipo,
    );
    expect(tipos).toEqual([
      'agenda.reserva_creada',
      'agenda.reserva_reprogramada',
      'agenda.reserva_cancelada',
    ]);
  });

  it('reprogramar a una hora llena o fuera de horario se rechaza', async () => {
    await prisma.bahia.update({ where: { id: bahias[1]! }, data: { activa: false } });
    const recepcion = await usuario('RECEPCION', 'recepcion@taller.example');
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const [m1, m2] = [await moto(ana.clienteId!, 'AAA11A'), await moto(ana.clienteId!, 'BBB22B')];
    await reservar(recepcion.token, m1.id, a('09:00'));
    const { body } = await reservar(recepcion.token, m2.id, a('10:00'));

    await http()
      .patch(`/reservas/${body.id}`)
      .set('Authorization', recepcion.token)
      .send({ inicio: a('09:30') })
      .expect(409);
    await http()
      .patch(`/reservas/${body.id}`)
      .set('Authorization', recepcion.token)
      .send({ inicio: a('07:00') })
      .expect(400);
    await http()
      .patch(`/reservas/${body.id}`)
      .set('Authorization', recepcion.token)
      .send({ inicio: a('10:30') })
      .expect(204);
  });

  it('cada quien ve sus reservas; el personal ve todas', async () => {
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const beto = await usuario('CLIENTE', 'beto@correo.example');
    const meca = await usuario('MECANICO', 'meca@taller.example');
    await reservar(ana.token, (await moto(ana.clienteId!, 'AAA11A')).id, a('09:00'));
    const deBeto = await reservar(
      beto.token,
      (await moto(beto.clienteId!, 'BBB22B')).id,
      a('09:00'),
    );

    const listar = (token: string) =>
      http().get('/reservas').query({ desde: LUNES, hasta: LUNES }).set('Authorization', token);
    expect((await listar(ana.token)).body).toHaveLength(1);
    expect((await listar(meca.token)).body).toHaveLength(2);
    await http()
      .post(`/reservas/${deBeto.body.id}/cancelar`)
      .set('Authorization', ana.token)
      .expect(403);
    await http()
      .post('/reservas/00000000-0000-4000-8000-000000000000/cancelar')
      .set('Authorization', ana.token)
      .expect(404);
  });

  it('sin horario configurado no hay reservas', async () => {
    await prisma.configuracionTaller.deleteMany();
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const m = await moto(ana.clienteId!, 'AAA11A');

    expect((await reservar(ana.token, m.id, a('09:00'))).status).toBe(409);
    await http()
      .get('/reservas/disponibilidad')
      .query({ paqueteId, fecha: LUNES })
      .set('Authorization', ana.token)
      .expect(409);
  });

  it('sin sesión se ven los servicios activos y las horas libres', async () => {
    await prisma.paqueteServicio.create({
      data: { tallerId, nombre: 'Viejo', precioManoObra: 1, minutosEstimados: 60, activo: false },
    });
    const paquetes = await http().get('/paquetes/publicos').expect(200);
    expect(paquetes.body.map((p: { nombre: string }) => p.nombre)).toEqual(['General']);

    const cupos = await http()
      .get('/reservas/disponibilidad')
      .query({ paqueteId, fecha: LUNES })
      .expect(200);
    expect(cupos.body.length).toBeGreaterThan(0);
    await http()
      .post('/reservas')
      .send({ paqueteId, inicio: a('09:00') })
      .expect(401);
  });

  it('sin bahías activas avisa en vez de mostrar el día vacío', async () => {
    await prisma.bahia.updateMany({ data: { activa: false } });
    const res = await http()
      .get('/reservas/disponibilidad')
      .query({ paqueteId, fecha: LUNES })
      .expect(409);
    expect(res.body.message).toMatch(/bahías/);
  });

  it('sin paquete se reserva una revisión de una hora con lo que le pasa a la moto', async () => {
    const libres = await http().get('/reservas/disponibilidad').query({ fecha: LUNES }).expect(200);
    const primero = libres.body[0] as { inicio: string; fin: string };
    expect(new Date(primero.fin).getTime() - new Date(primero.inicio).getTime()).toBe(60 * 60_000);

    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const m = await moto(ana.clienteId!, 'AAA11A');
    await http()
      .post('/reservas')
      .set('Authorization', ana.token)
      .send({ motoId: m.id, inicio: a('09:00'), motivo: 'Hace un ruido al frenar' })
      .expect(201);
    const { body } = await http()
      .get(`/reservas?desde=${LUNES}&hasta=${LUNES}`)
      .set('Authorization', ana.token)
      .expect(200);
    expect(body[0]).toMatchObject({ paquete: 'Revisión', motivo: 'Hace un ruido al frenar' });
  });

  it('domingos y festivos fijos quedan cerrados sin configurar nada', async () => {
    for (const fecha of ['2030-01-06', '2030-12-25', '2030-07-20']) {
      const { body } = await http().get('/reservas/disponibilidad').query({ fecha }).expect(200);
      expect(body).toEqual([]);
    }
    const { body } = await http()
      .get('/dias-cerrados')
      .query({ desde: '2030-12-22', hasta: '2030-12-25' })
      .expect(200);
    expect(body).toEqual([
      { fecha: '2030-12-22', motivo: 'Domingo', fijo: true },
      { fecha: '2030-12-25', motivo: 'Navidad', fijo: true },
    ]);
  });

  it('el mecánico bloquea un festivo móvil y nadie puede reservar ese día', async () => {
    const mecanico = await usuario('MECANICO', 'meca@taller.example');
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    await http()
      .post('/dias-cerrados')
      .set('Authorization', ana.token)
      .send({ fecha: LUNES, motivo: 'Vacaciones del mecánico' })
      .expect(403);
    await http()
      .post('/dias-cerrados')
      .set('Authorization', mecanico.token)
      .send({ fecha: LUNES, motivo: 'Vacaciones del mecánico' })
      .expect(201);
    const libres = await http().get('/reservas/disponibilidad').query({ fecha: LUNES }).expect(200);
    expect(libres.body).toEqual([]);
    const m = await moto(ana.clienteId!, 'AAA11A');
    await http()
      .post('/reservas')
      .set('Authorization', ana.token)
      .send({ motoId: m.id, inicio: a('09:00') })
      .expect(400);
    // El taller sí puede agendar si decide abrir ese día.
    await http()
      .post('/reservas')
      .set('Authorization', (await usuario('RECEPCION', 'recepcion@taller.example')).token)
      .send({ motoId: m.id, inicio: a('09:00') })
      .expect(201);
    const { body } = await http()
      .get('/dias-cerrados')
      .query({ desde: LUNES, hasta: LUNES })
      .expect(200);
    expect(body).toEqual([{ fecha: LUNES, motivo: 'Vacaciones del mecánico', fijo: false }]);

    await http().delete(`/dias-cerrados/${LUNES}`).set('Authorization', mecanico.token).expect(204);
    const otraVez = await http()
      .get('/reservas/disponibilidad')
      .query({ fecha: LUNES })
      .expect(200);
    expect(otraVez.body.length).toBeGreaterThan(0);
  });

  it('dice qué días del rango tienen horas libres, sin domingos ni días llenos', async () => {
    const semana = { desde: LUNES, hasta: '2030-01-20' };
    const { body } = await http().get('/reservas/dias-disponibles').query(semana).expect(200);
    expect(body).toEqual([
      '2030-01-14',
      '2030-01-15',
      '2030-01-16',
      '2030-01-17',
      '2030-01-18',
      '2030-01-19',
    ]);
  });

  it('una reserva vieja que no se cumplió queda como No llegó y no frena otra', async () => {
    const ana = await usuario('CLIENTE', 'ana@correo.example');
    const m = await moto(ana.clienteId!, 'AAA11A');
    // Cita del viernes anterior que nunca se recibió (el reloj está en el domingo 6).
    const vieja = await prisma.reserva.create({
      data: {
        tallerId,
        motoId: m.id,
        bahiaId: bahias[0]!,
        inicio: instanteColombia('2030-01-04', '09:00'),
        fin: instanteColombia('2030-01-04', '10:00'),
      },
    });
    await http()
      .post('/reservas')
      .set('Authorization', ana.token)
      .send({ motoId: m.id, inicio: a('09:00') })
      .expect(201);
    expect((await prisma.reserva.findUniqueOrThrow({ where: { id: vieja.id } })).estado).toBe(
      'NO_LLEGO',
    );
    // Con una futura pendiente, otra para la misma moto sigue frenada.
    await http()
      .post('/reservas')
      .set('Authorization', ana.token)
      .send({ motoId: m.id, inicio: a('10:00') })
      .expect(409);
  });
});
