import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { corridaQueCobra, fechaDeRenovacion } from '../src/shared/domain/estado-taller.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const SLUG = 'checkout-suscripcion';

describe('Checkout de suscripción (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE periodo_pagado, cobro, perfil_cobro CASCADE`;
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, pago, bahia, repuesto, auditoria, outbox CASCADE`;
  });

  it('muestra prueba, precio, cobertura y fecha de renovación antes de pagar', async () => {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    const finPrueba = new Date('2030-04-14T15:30:00.000Z');
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: {
        exentoCobro: false,
        gratisHasta: null,
        precioMensualEspecialCop: null,
        pruebaHasta: finPrueba,
      },
    });

    const durantePrueba = await conTaller(app.getHttpServer(), SLUG)
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(200);

    expect(durantePrueba.body).toMatchObject({
      plan: 'PRO',
      valorCop: 199_000,
      pruebaHasta: finPrueba.toISOString(),
      coberturaHasta: finPrueba.toISOString(),
      periodoPagadoDesde: null,
      periodoPagadoHasta: null,
      periodoInicioSiguiente: finPrueba.toISOString(),
      periodoFinSiguiente: '2030-05-14T15:30:00.000Z',
      proximaFechaCobro: null,
      // La renovación vence el 11 a las 10:30 a. m.; el cobro corre a las 7:00 del día siguiente.
      proximoCobroSiPagaHoy: '2030-05-12T12:00:00.000Z',
      renovacionAuto: false,
      tienePerfil: false,
      tarjeta: null,
    });
  });

  it('expone el precio especial y la vigencia de la gratuidad en la suscripción del taller', async () => {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    const gratisHasta = new Date('2099-11-12T15:30:00.000Z');
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: { exentoCobro: false, gratisHasta, precioMensualEspecialCop: 142_000 },
    });
    try {
      await conTaller(app.getHttpServer(), SLUG)
        .get('/cobros/configuracion')
        .set('Authorization', taller.admin.token)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            valorCop: 142_000,
            exentoCobro: true,
            gratisHasta: gratisHasta.toISOString(),
          }),
        );
    } finally {
      await prisma.taller.update({
        where: { id: taller.tallerId },
        data: { gratisHasta: null, precioMensualEspecialCop: null },
      });
    }
  });

  it('lista el historial paginado y solo los cobros del taller autenticado', async () => {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    const otroTaller = await crearTallerDePrueba(prisma, `${SLUG}-otro`);
    const creadoEn = new Date('2030-01-01T12:00:00.000Z');
    const filas = Array.from({ length: 21 }, (_, indice) => ({
      tallerId: taller.tallerId,
      periodoInicio: new Date(creadoEn.getTime() + indice * 86_400_000),
      periodoFin: new Date(creadoEn.getTime() + (indice + 30) * 86_400_000),
      plan: 'PRO' as const,
      valorCop: 199_000,
      intento: 1,
      estado: indice === 0 ? ('APROBADO' as const) : ('RECHAZADO' as const),
      bill: `TLB-HIST-${indice}`,
      creadoEn: new Date(creadoEn.getTime() + indice * 1_000),
    }));
    const primeraFila = filas[0];
    if (!primeraFila) throw new Error('La prueba necesita al menos un cobro.');
    await prisma.cobro.createMany({ data: filas });
    await prisma.periodoPagado.create({
      data: {
        tallerId: taller.tallerId,
        cobroId: (await prisma.cobro.findUniqueOrThrow({ where: { bill: 'TLB-HIST-0' } })).id,
        inicio: primeraFila.periodoInicio,
        fin: primeraFila.periodoFin,
        plan: 'PRO',
      },
    });
    const cobroOtroTaller = await prisma.cobro.create({
      data: {
        tallerId: otroTaller.tallerId,
        periodoInicio: creadoEn,
        periodoFin: new Date(creadoEn.getTime() + 30 * 86_400_000),
        plan: 'PRO',
        valorCop: 199_000,
        intento: 1,
        estado: 'APROBADO',
        bill: 'TLB-HIST-OTRO-TALLER',
        creadoEn: new Date(creadoEn.getTime() + 100_000),
      },
    });

    const primeraPagina = await conTaller(app.getHttpServer(), SLUG)
      .get('/cobros/historial')
      .set('Authorization', taller.admin.token)
      .expect(200);

    expect(primeraPagina.body.cobros).toHaveLength(20);
    expect(primeraPagina.body.cobros[0].bill).toBe('TLB-HIST-20');
    expect(primeraPagina.body.cobros).not.toContainEqual(
      expect.objectContaining({ bill: 'TLB-HIST-OTRO-TALLER' }),
    );
    expect(primeraPagina.body.siguienteCursor).toBeTruthy();
    await conTaller(app.getHttpServer(), SLUG)
      .get(`/cobros/historial?cursor=${cobroOtroTaller.id}`)
      .set('Authorization', taller.admin.token)
      .expect(400);
    const segundaPagina = await conTaller(app.getHttpServer(), SLUG)
      .get(`/cobros/historial?cursor=${String(primeraPagina.body.siguienteCursor)}`)
      .set('Authorization', taller.admin.token)
      .expect(200);
    expect(segundaPagina.body).toMatchObject({
      cobros: [
        {
          bill: 'TLB-HIST-0',
          estado: 'APROBADO',
          periodo: {
            inicio: primeraFila.periodoInicio.toISOString(),
            fin: primeraFila.periodoFin.toISOString(),
          },
        },
      ],
      siguienteCursor: null,
    });
  });

  it('tokeniza un medio simulado, cobra el precio del plan y activa la suscripción vencida', async () => {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: {
        exentoCobro: false,
        estado: 'SOLO_LECTURA',
        pruebaHasta: new Date('2020-01-01T00:00:00Z'),
      },
    });

    const respuesta = await conTaller(app.getHttpServer(), SLUG)
      .post('/cobros/checkout')
      .set('Authorization', taller.admin.token)
      .send({
        tokenTarjeta: 'simulacion-local',
        nombre: 'Ana',
        apellido: 'Paz',
        email: 'ana@example.com',
        tipoDocumento: 'CC',
        documento: '12345678',
        contacto: {
          direccion: 'Calle 10 # 5-20',
          departamento: 'Antioquia',
          ciudad: 'Medellín',
          celular: '3001234567',
          telefono: null,
        },
        aceptaRenovacion: true,
        coberturaHasta: '2020-01-01T00:00:00.000Z',
      })
      .expect(200);

    expect(respuesta.body).toMatchObject({ estado: 'APROBADO', plan: 'PRO', valorCop: 199_000 });
    expect(typeof respuesta.body.bill).toBe('string');
    const estado = await conTaller(app.getHttpServer(), SLUG)
      .get(`/cobros/estado/${String(respuesta.body.bill)}`)
      .set('Authorization', taller.admin.token)
      .expect(200);
    expect(estado.body).toMatchObject({ estado: 'APROBADO', valorCop: 199_000 });
    await expect(
      prisma.perfilCobro.findUnique({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({ marca: 'Visa', ultimosCuatro: '4242' });
    await expect(
      prisma.cobro.findFirst({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({
      estado: 'APROBADO',
      valorCop: 199_000,
    });
    await expect(
      prisma.periodoPagado.count({ where: { tallerId: taller.tallerId } }),
    ).resolves.toBe(1);
    await expect(
      prisma.taller.findUnique({ where: { id: taller.tallerId } }),
    ).resolves.toMatchObject({ estado: 'ACTIVO' });

    const configuracion = await conTaller(app.getHttpServer(), SLUG)
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(200);
    const periodo = await prisma.periodoPagado.findFirstOrThrow({
      where: { tallerId: taller.tallerId },
      orderBy: { fin: 'desc' },
    });
    const proximaFechaCobro = corridaQueCobra(fechaDeRenovacion(periodo.fin));
    expect(configuracion.body).toMatchObject({
      renovacionAuto: true,
      tienePerfil: true,
      coberturaHasta: periodo.fin.toISOString(),
      periodoPagadoDesde: periodo.inicio.toISOString(),
      periodoPagadoHasta: periodo.fin.toISOString(),
      proximaFechaCobro: proximaFechaCobro.toISOString(),
      tarjeta: { marca: 'Visa', ultimosCuatro: '4242' },
    });
    await conTaller(app.getHttpServer(), SLUG)
      .post('/cobros/cancelar-renovacion')
      .set('Authorization', taller.admin.token)
      .expect(200, { renovacionAuto: false });
    await expect(
      prisma.perfilCobro.findUnique({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({ renovacionAuto: false });
    await conTaller(app.getHttpServer(), SLUG)
      .post('/cobros/activar-renovacion')
      .set('Authorization', taller.admin.token)
      .expect(200, { renovacionAuto: true });
    await expect(
      prisma.perfilCobro.findUnique({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({ renovacionAuto: true });
  });

  it('comprueba la pasarela antes del pago, solo para la administración del taller', async () => {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: { estado: 'SOLO_LECTURA' },
    });
    const preparar = () => conTaller(app.getHttpServer(), SLUG).post('/cobros/preparar');

    await preparar().set('Authorization', taller.admin.token).expect(200, { listo: true });
    await preparar().set('Authorization', taller.mecanico.token).expect(403);
    await preparar().expect(401);
  });

  it('impide el checkout sin aceptación explícita de renovación', async () => {
    const taller = await crearTallerDePrueba(prisma, SLUG);

    await conTaller(app.getHttpServer(), SLUG)
      .post('/cobros/checkout')
      .set('Authorization', taller.admin.token)
      .send({
        tokenTarjeta: 'simulacion-local',
        nombre: 'Ana',
        apellido: 'Paz',
        email: 'ana@example.com',
        tipoDocumento: 'CC',
        documento: '12345678',
        contacto: {
          direccion: 'Calle 10 # 5-20',
          departamento: 'Antioquia',
          ciudad: 'Medellín',
          celular: '3001234567',
          telefono: null,
        },
        coberturaHasta: null,
      })
      .expect(400);
  });
});
