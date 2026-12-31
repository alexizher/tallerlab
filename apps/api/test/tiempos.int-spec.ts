import { randomUUID } from 'node:crypto';
import { entregaSugerida, reporteTiempos } from '@tallerlab/contracts';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import type { EstadoOrden } from '../src/generated/prisma/enums.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import {
  conTaller,
  crearPersonal,
  crearTallerDePrueba,
  firmarToken,
  numeroOrden,
} from './apoyo/taller-de-prueba.js';

const HORA_MS = 3_600_000;
type Paso = readonly [EstadoOrden, Date];
type TallerDePrueba = Awaited<ReturnType<typeof crearTallerDePrueba>>;

describe('Tiempos por etapa (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let a: TallerDePrueba;
  let b: TallerDePrueba;
  let motoId: string;
  let mecanico: { id: string; token: string };
  let admin: string;
  let recepcion: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });
  afterAll(async () => app.close());

  const personal = async (taller: TallerDePrueba, rol: 'ADMIN' | 'RECEPCION' | 'MECANICO') => {
    const id = await crearPersonal(
      prisma,
      taller.tallerId,
      `${rol}-${randomUUID()}@t.example`,
      rol,
    );
    return { id, token: await firmarToken({ id, tallerId: taller.tallerId, rol }) };
  };

  beforeEach(async () => {
    const sufijo = randomUUID().slice(0, 8);
    a = await crearTallerDePrueba(prisma, `tiempos-a-${sufijo}`);
    b = await crearTallerDePrueba(prisma, `tiempos-b-${sufijo}`);
    mecanico = await personal(a, 'MECANICO');
    admin = (await personal(a, 'ADMIN')).token;
    recepcion = (await personal(a, 'RECEPCION')).token;
    const moto = await prisma.moto.create({
      data: {
        tallerId: a.tallerId,
        clienteId: a.cliente.clienteId,
        placa: 'TMP12A',
        marca: 'Kuntur',
        modelo: 'KMAX',
        cilindraje: 155,
        kmActual: 1,
        kmActualEn: new Date(),
      },
    });
    motoId = moto.id;
  });

  /** Crea una orden que pasó por esos estados; el último es el actual. */
  const orden = async (pasos: readonly Paso[], mecanicoId: string | null = null) => {
    const { id } = await prisma.orden.create({
      data: {
        tallerId: a.tallerId,
        numero: numeroOrden(),
        motoId,
        mecanicoId,
        estado: pasos.at(-1)?.[0] ?? 'RECIBIDA',
        kmIngreso: 1,
        gasolinaIngreso: 50,
        firmaIngresoKey: 'f',
        historial: {
          create: pasos.map(([estado, en], i) => ({
            tallerId: a.tallerId,
            de: pasos[i - 1]?.[0] ?? null,
            a: estado,
            en,
          })),
        },
      },
    });
    return id;
  };
  const hace = (horas: number) => new Date(Date.now() - horas * HORA_MS);
  /** Cada una dura 2 horas en diagnóstico y 10 en reparación. */
  const terminadas = (cuantas: number) =>
    Promise.all(
      Array.from({ length: cuantas }, () =>
        orden([
          ['RECIBIDA', hace(500)],
          ['EN_DIAGNOSTICO', hace(499)],
          ['EN_REPARACION', hace(497)],
          ['LISTA_PARA_ENTREGA', hace(487)],
        ]),
      ),
    );
  const pedir = (ruta: string, token: string, slug = a.slug) =>
    conTaller(app.getHttpServer(), slug).get(ruta).set('Authorization', token);

  it('promedia cada etapa en el mes y en total, y la separa por mecánico', async () => {
    const en = (dia: string, hora: number) =>
      new Date(`${dia}T${String(hora).padStart(2, '0')}:00:00-05:00`);
    await orden(
      [
        ['EN_REPARACION', en('2026-05-10', 8)],
        ['CONTROL_CALIDAD', en('2026-05-10', 10)],
        ['EN_REPARACION', en('2026-05-10', 11)],
        ['LISTA_PARA_ENTREGA', en('2026-05-10', 13)],
      ],
      mecanico.id,
    );
    await orden([
      ['EN_REPARACION', en('2026-04-10', 8)],
      ['LISTA_PARA_ENTREGA', en('2026-04-10', 16)],
    ]);
    await orden([
      ['EN_REPARACION', en('2026-05-11', 1)],
      ['CANCELADA', en('2026-05-11', 23)],
    ]);

    const res = await pedir('/tiempos?mes=2026-05', admin).expect(200);

    const reporte = reporteTiempos.parse(res.body);
    const reparacion = (etapas: typeof reporte.taller) =>
      etapas.find((e) => e.etapa === 'EN_REPARACION');
    expect(reparacion(reporte.taller)).toEqual({
      etapa: 'EN_REPARACION',
      mes: { horas: 4, ordenes: 1 },
      total: { horas: 6, ordenes: 2 },
    });
    expect(reporte.mecanicos.map((m) => m.id)).toEqual([mecanico.id]);
    expect(reparacion(reporte.mecanicos[0]?.etapas ?? [])?.total).toEqual({ horas: 4, ordenes: 1 });
    // Sigue en esa etapa: todavía no hay tiempo que promediar.
    expect(reporte.taller.find((e) => e.etapa === 'LISTA_PARA_ENTREGA')?.total).toBeNull();
  });

  it('marca la orden que pasa del doble del promedio de su etapa', async () => {
    await terminadas(5);
    const demorada = await orden([
      ['RECIBIDA', hace(30)],
      ['EN_DIAGNOSTICO', hace(5)],
    ]);
    const aTiempo = await orden(
      [
        ['RECIBIDA', hace(30)],
        ['EN_REPARACION', hace(19)],
      ],
      mecanico.id,
    );

    const { body } = await pedir('/tiempos/demoradas', recepcion).expect(200);

    const ids = body.map((o: { ordenId: string }) => o.ordenId);
    expect(ids).toContain(demorada);
    expect(ids).not.toContain(aTiempo);
    expect(body.find((o: { ordenId: string }) => o.ordenId === demorada).promedioHoras).toBeCloseTo(
      2,
    );
    expect((await pedir('/tiempos/demoradas', mecanico.token).expect(200)).body).toEqual([]);
  });

  it('suma las veces anteriores en la misma etapa', async () => {
    await terminadas(5);
    const devuelta = await orden([
      ['EN_REPARACION', hace(25)],
      ['CONTROL_CALIDAD', hace(6)],
      ['EN_REPARACION', hace(5)],
    ]);

    const { body } = await pedir('/tiempos/demoradas', admin).expect(200);

    expect(body).toEqual([expect.objectContaining({ ordenId: devuelta, etapa: 'EN_REPARACION' })]);
    expect(body[0].horas).toBeCloseTo(24, 1);
  });

  it('con pocas órdenes no marca demoras ni sugiere fecha', async () => {
    await terminadas(4);
    const id = await orden([['EN_DIAGNOSTICO', hace(1)]]);
    await orden([['EN_DIAGNOSTICO', hace(400)]]);

    expect((await pedir('/tiempos/demoradas', admin).expect(200)).body).toEqual([]);
    expect((await pedir(`/tiempos/ordenes/${id}/entrega`, admin).expect(200)).body).toEqual({
      fecha: null,
      ordenes: 4,
    });
  });

  it('sugiere la entrega con lo que tardaron otras desde la misma etapa', async () => {
    await terminadas(5);
    const reciente = await orden([['EN_DIAGNOSTICO', hace(1)]]);
    const pasada = await orden([['EN_DIAGNOSTICO', hace(100)]]);

    const res = await pedir(`/tiempos/ordenes/${reciente}/entrega`, recepcion).expect(200);

    const { fecha, ordenes } = entregaSugerida.parse(res.body);
    expect(ordenes).toBe(5);
    // Falta 11 horas: hoy, o el siguiente día que atiendan.
    expect(fecha).not.toBeNull();
    expect(Date.parse(`${fecha}T23:59:59-05:00`)).toBeGreaterThan(Date.now() + 10 * HORA_MS);
    const tarde = await pedir(`/tiempos/ordenes/${pasada}/entrega`, recepcion).expect(200);
    expect(tarde.body.fecha).toBeNull();
  });

  it('cada quien ve lo que le toca', async () => {
    await terminadas(5);
    const id = await orden([['EN_DIAGNOSTICO', hace(1)]]);
    await pedir('/tiempos?mes=2026-13', admin).expect(400);
    await pedir('/tiempos?mes=2026-05', recepcion).expect(403);
    await pedir('/tiempos/demoradas', a.cliente.token).expect(403);
    await pedir(`/tiempos/ordenes/${id}/entrega`, mecanico.token).expect(403);

    const otroAdmin = (await personal(b, 'ADMIN')).token;
    const ajeno = await pedir('/tiempos?mes=2026-05', otroAdmin, b.slug).expect(200);
    expect(ajeno.body.mecanicos).toEqual([]);
    expect(ajeno.body.taller.every((e: { total: unknown }) => e.total === null)).toBe(true);
    const entrega = await pedir(`/tiempos/ordenes/${id}/entrega`, otroAdmin, b.slug).expect(200);
    expect(entrega.body).toEqual({ fecha: null, ordenes: 0 });
  });
});
