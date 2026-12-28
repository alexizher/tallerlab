import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { EnviadorCorreo } from '../src/shared/domain/index.js';
import { ENVIADOR_CORREO } from '../src/shared/domain/index.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { EnviarAvisoSuscripcion } from '../src/modules/cobros/application/enviar-aviso-suscripcion.js';
import { PASARELA_PAGO, type PasarelaPago } from '../src/modules/cobros/domain/pasarela-pago.js';
import { ProgramadorCobros } from '../src/modules/cobros/infrastructure/programador-cobros.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const SLUG = 'avisos-prueba';
const FIN = new Date('2027-03-03T23:00:00.000Z');
const TRES_DIAS = new Date('2027-02-28T12:00:00.000Z');
const UN_DIA = new Date('2027-03-02T12:00:00.000Z');
const VENCIDA = new Date('2027-03-04T12:00:00.000Z');
const DIA = 86_400_000;

type Correo = Parameters<EnviadorCorreo['enviar']>[0];

describe('Avisos de fin de prueba (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let avisos: EnviarAvisoSuscripcion;
  let tallerId: string;
  const correos: Correo[] = [];
  let fallaCorreo = false;
  const telegram = { TELEGRAM_BOT_TOKEN: '' };

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const env = Object.assign(telegram, {
      ...loadEnv(process.env),
      TELEGRAM_BOT_TOKEN: '',
      PAYMENTS_PROVIDER: 'pagosim',
      PAGOSIM_TEST: true,
      PAGOSIM_PUBLIC_KEY: 'publica-pruebas',
      PAGOSIM_PRIVATE_KEY: 'privada-pruebas',
      PAGOSIM_P_CUST_ID_CLIENTE: 'cust-pruebas',
      PAGOSIM_P_KEY: 'pkey-pruebas',
      PAYMENTS_PUBLIC_BASE_URL: 'https://tallerlab.example.test',
      APP_URL: 'https://tallerlab.example.test',
      APP_URL_POR_TALLER: true,
    });
    const pasarela: PasarelaPago = {
      crearCliente: vi.fn(),
      agregarTarjeta: vi.fn(),
      consultar: vi.fn(),
      cobrar: vi.fn(),
    };
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(PASARELA_PAGO)
      .useValue(pasarela)
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: async (correo: Correo) => {
          if (fallaCorreo) throw new Error('sin servicio');
          correos.push(correo);
        },
      })
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    avisos = app.get(EnviarAvisoSuscripcion);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE periodo_pagado, cobro, perfil_cobro, aviso_suscripcion CASCADE`;
    await prisma.$executeRaw`TRUNCATE tarea_diaria`;
    const taller = await crearTallerDePrueba(prisma, SLUG);
    tallerId = taller.tallerId;
    await prisma.taller.update({
      where: { id: tallerId },
      data: { exentoCobro: false, estado: 'PRUEBA', pruebaHasta: FIN },
    });
    correos.length = 0;
    fallaCorreo = false;
    telegram.TELEGRAM_BOT_TOKEN = '';
  });

  const marcas = () => prisma.avisoSuscripcion.findMany({ where: { tallerId } });

  it('3 días antes avisa al administrador con la fecha y el enlace del taller', async () => {
    const resultado = await avisos.ejecutar(tallerId, TRES_DIAS);

    expect(resultado).toEqual({ ok: true, value: 'PRUEBA_3_DIAS' });
    expect(correos).toHaveLength(1);
    expect(correos[0]!.para).toBe(`admin@${SLUG}.example`);
    expect(correos[0]!.texto).toContain('3 de marzo de 2027');
    expect(correos[0]!.texto).toContain(
      `https://${SLUG}.tallerlab.example.test/taller/suscripcion`,
    );
    expect(await marcas()).toHaveLength(1);
  });

  it('con Telegram activo sale el correo y un solo aviso a la cola', async () => {
    telegram.TELEGRAM_BOT_TOKEN = '123:pruebas';
    const enCola = () =>
      prisma.outbox.count({ where: { tallerId, tipo: 'cobros.aviso_telegram' } });

    expect(await avisos.ejecutar(tallerId, TRES_DIAS)).toEqual({
      ok: true,
      value: 'PRUEBA_3_DIAS',
    });
    expect(await avisos.ejecutar(tallerId, TRES_DIAS)).toEqual({ ok: true, value: null });
    expect(correos).toHaveLength(1);
    expect(await enCola()).toBe(1);
  });

  it('1 día antes manda el aviso corto y el de 3 días no se repite', async () => {
    await avisos.ejecutar(tallerId, TRES_DIAS);
    const resultado = await avisos.ejecutar(tallerId, UN_DIA);

    expect(resultado).toEqual({ ok: true, value: 'PRUEBA_1_DIA' });
    expect(correos).toHaveLength(2);
    expect((await marcas()).map((m) => m.tipo).sort()).toEqual(['PRUEBA_1_DIA', 'PRUEBA_3_DIAS']);
  });

  it('al pasar a solo lectura sin pago avisa con el enlace para activar', async () => {
    const resultado = await avisos.ejecutar(tallerId, VENCIDA);

    expect(resultado).toEqual({ ok: true, value: 'SOLO_LECTURA' });
    expect(correos[0]!.texto).toContain('solo lectura');
    expect(correos[0]!.texto).toContain('/suscripcion');
  });

  it('el mismo día no envía dos veces', async () => {
    await avisos.ejecutar(tallerId, TRES_DIAS);
    const segunda = await avisos.ejecutar(tallerId, TRES_DIAS);

    expect(segunda).toEqual({ ok: true, value: null });
    expect(correos).toHaveLength(1);
  });

  it('dos corridas a la vez envían un solo correo', async () => {
    const [a, b] = await Promise.all([
      avisos.ejecutar(tallerId, TRES_DIAS),
      avisos.ejecutar(tallerId, TRES_DIAS),
    ]);

    expect(correos).toHaveLength(1);
    expect([a, b].filter((r) => r.ok && r.value !== null)).toHaveLength(1);
  });

  it('un taller exento de cobro no recibe nada', async () => {
    await prisma.taller.update({ where: { id: tallerId }, data: { exentoCobro: true } });

    expect(await avisos.ejecutar(tallerId, TRES_DIAS)).toEqual({ ok: true, value: null });
    expect(correos).toHaveLength(0);
    expect(await marcas()).toHaveLength(0);
  });

  it('un taller con el periodo pagado cubriendo el fin de la prueba no recibe nada', async () => {
    const cobro = await prisma.cobro.create({
      data: {
        tallerId,
        periodoInicio: FIN,
        periodoFin: new Date(FIN.getTime() + 30 * DIA),
        plan: 'TALLER',
        valorCop: 119_000,
        intento: 1,
        estado: 'APROBADO',
        bill: `TLB-aviso-${tallerId}`,
      },
    });
    await prisma.periodoPagado.create({
      data: {
        tallerId,
        cobroId: cobro.id,
        inicio: FIN,
        fin: new Date(FIN.getTime() + 30 * DIA),
        plan: 'TALLER',
      },
    });

    expect(await avisos.ejecutar(tallerId, TRES_DIAS)).toEqual({ ok: true, value: null });
    expect(await avisos.ejecutar(tallerId, VENCIDA)).toEqual({ ok: true, value: null });
    expect(correos).toHaveLength(0);
  });

  it('si el correo falla borra la marca y reintenta en la corrida siguiente', async () => {
    fallaCorreo = true;
    const fallida = await avisos.ejecutar(tallerId, TRES_DIAS);

    expect(fallida).toEqual({ ok: false, error: 'CORREO_FALLIDO' });
    expect(await marcas()).toHaveLength(0);

    fallaCorreo = false;
    const reintento = await avisos.ejecutar(tallerId, TRES_DIAS);
    expect(reintento).toEqual({ ok: true, value: 'PRUEBA_3_DIAS' });
    expect(correos).toHaveLength(1);
  });

  it('sin administrador con correo devuelve el error y no deja marca', async () => {
    await prisma.membresia.deleteMany({ where: { tallerId, rol: 'ADMIN' } });

    expect(await avisos.ejecutar(tallerId, TRES_DIAS)).toEqual({
      ok: false,
      error: 'SIN_DESTINATARIO',
    });
    expect(await marcas()).toHaveLength(0);
  });

  it('el programador diario manda el aviso y dos corridas el mismo día no repiten', async () => {
    const programador = app.get(ProgramadorCobros);
    // 12:00 UTC son las 7 a. m. en Bogotá.
    const ahora = new Date('2027-02-28T12:00:00.000Z');

    expect(await programador.correrSiToca(ahora)).toBe(true);
    expect(await programador.correrSiToca(ahora)).toBe(false);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.para).toBe(`admin@${SLUG}.example`);
  });
});
