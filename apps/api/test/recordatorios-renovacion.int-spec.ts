import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PASARELA_PAGO, type PasarelaPago } from '../src/modules/cobros/domain/pasarela-pago.js';
import { EnviarRecordatorios } from '../src/modules/cobros/infrastructure/enviar-recordatorios.js';
import { ProgramadorCobros } from '../src/modules/cobros/infrastructure/programador-cobros.js';
import {
  HISTORIAL_PANEL_PLATAFORMA,
  type HistorialPanelPlataforma,
} from '../src/modules/plataforma/domain/panel-plataforma.js';
import {
  CIFRADOR,
  type Cifrador,
  ENVIADOR_CORREO,
  type EnviadorCorreo,
} from '../src/shared/domain/index.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const SLUG = 'recordatorios';
// Pagado hasta el 31 de marzo de 2027 a las 6 a. m. en Bogotá: se cobra el 28 a las 7.
const FIN = new Date('2027-03-31T11:00:00.000Z');
const el = (dia: string) => new Date(`2027-${dia}T13:00:00.000Z`);

type Correo = Parameters<EnviadorCorreo['enviar']>[0];

describe('Recordatorios de renovación (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let recordatorios: EnviarRecordatorios;
  let tallerId: string;
  const correos: Correo[] = [];
  let fallaCorreo = false;
  const cobrar = vi.fn();

  beforeAll(async () => {
    for (const nivel of ['log', 'warn', 'error'] as const)
      vi.spyOn(Logger.prototype, nivel).mockImplementation(() => undefined);
    const pasarela: PasarelaPago = {
      preparar: vi.fn(),
      crearCliente: vi.fn(),
      consultar: vi.fn(),
      cobrar,
    };
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({
        ...loadEnv(process.env),
        TELEGRAM_BOT_TOKEN: '123:pruebas',
        PAYMENTS_PROVIDER: 'pagosim',
        PAGOSIM_TEST: true,
        PAGOSIM_PUBLIC_KEY: 'publica-pruebas',
        PAGOSIM_PRIVATE_KEY: 'privada-pruebas',
        PAGOSIM_P_CUST_ID_CLIENTE: 'cust-pruebas',
        PAGOSIM_P_KEY: 'pkey-pruebas',
        PAYMENTS_PUBLIC_BASE_URL: 'https://tallerlab.example.test',
        APP_URL: 'https://tallerlab.example.test',
        APP_URL_POR_TALLER: true,
      })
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
    recordatorios = app.get(EnviarRecordatorios);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  const pagarHasta = async (fin: Date, bill: string) => {
    const inicio = new Date(fin.getTime() - 30 * 86_400_000);
    const cobro = await prisma.cobro.create({
      data: {
        tallerId,
        periodoInicio: inicio,
        periodoFin: fin,
        plan: 'TALLER',
        valorCop: 5000,
        intento: 1,
        estado: 'APROBADO',
        bill,
        aplicadoEn: inicio,
        creadoEn: inicio,
      },
    });
    await prisma.periodoPagado.create({
      data: { tallerId, cobroId: cobro.id, inicio, fin, plan: 'TALLER' },
    });
  };

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE periodo_pagado, cobro, perfil_cobro, aviso_renovacion CASCADE`;
    await prisma.$executeRaw`TRUNCATE tarea_diaria`;
    ({ tallerId } = await crearTallerDePrueba(prisma, SLUG));
    await prisma.outbox.deleteMany({ where: { tallerId } });
    await prisma.taller.update({
      where: { id: tallerId },
      data: {
        estado: 'ACTIVO',
        exentoCobro: false,
        gratisHasta: null,
        pruebaHasta: null,
        plan: 'TALLER',
        planSiguiente: null,
        precioMensualEspecialCop: 5000,
      },
    });
    const cifrador = app.get<Cifrador>(CIFRADOR);
    await prisma.perfilCobro.create({
      data: {
        tallerId,
        pagosimClienteId: `pagosim-${tallerId}`,
        tokenCifrado: cifrador.cifrar('token-prueba'),
        nombre: 'Ana',
        apellido: 'Paz',
        email: 'pagadora@example.com',
        tipoDocumento: 'CC',
        documentoCifrado: cifrador.cifrar('12345678'),
        ipCifrada: cifrador.cifrar('203.0.113.10'),
        marca: 'VISA',
        ultimosCuatro: '7265',
        tarjetaVence: '2031-05',
      },
    });
    await pagarHasta(FIN, 'RECORDATORIO-1');
    correos.length = 0;
    fallaCorreo = false;
    cobrar.mockReset();
  });

  const enCola = () => prisma.outbox.count({ where: { tallerId, tipo: 'cobros.aviso_telegram' } });
  const perfil = (data: object) => prisma.perfilCobro.update({ where: { tallerId }, data });

  it('avisa la renovación una sola vez al administrador, por correo y Telegram', async () => {
    await recordatorios.ejecutar(tallerId, el('03-24'));
    expect(correos).toHaveLength(0);

    await Promise.all([
      recordatorios.ejecutar(tallerId, el('03-25')),
      recordatorios.ejecutar(tallerId, el('03-25')),
    ]);
    await recordatorios.ejecutar(tallerId, el('03-26'));

    expect(correos).toHaveLength(1);
    expect(correos[0]).toMatchObject({ para: `admin@${SLUG}.example` });
    expect(correos[0]!.texto).toContain('$5.000 COP a la tarjeta VISA terminada en 7265');
    expect(correos[0]!.texto).toContain(
      `https://${SLUG}.tallerlab.example.test/taller/suscripcion`,
    );
    expect(await enCola()).toBe(1);
  });

  it('vuelve a avisar en el periodo siguiente', async () => {
    await recordatorios.ejecutar(tallerId, el('03-25'));
    await pagarHasta(new Date('2027-04-30T11:00:00.000Z'), 'RECORDATORIO-2');
    await recordatorios.ejecutar(tallerId, el('03-26'));
    expect(correos).toHaveLength(1);
    await recordatorios.ejecutar(tallerId, el('04-25'));
    expect(correos).toHaveLength(2);
  });

  it('avisa la fecha nueva si una cortesía aplaza un cobro ya anunciado', async () => {
    await recordatorios.ejecutar(tallerId, el('03-25'));
    await prisma.taller.update({
      where: { id: tallerId },
      data: { gratisHasta: new Date('2027-04-20T11:00:00.000Z') },
    });
    await recordatorios.ejecutar(tallerId, el('03-26'));
    expect(correos).toHaveLength(1);
    await recordatorios.ejecutar(tallerId, el('04-18'));
    expect(correos).toHaveLength(2);
    expect(correos[1]!.asunto).toContain('se renueva el 20 de abril de 2027');
  });

  it('pide otra tarjeta cuando la guardada estará vencida el día del cobro', async () => {
    await perfil({ tarjetaVence: '2027-02' });
    await recordatorios.ejecutar(tallerId, el('03-21'));
    expect(correos.map((c) => c.asunto)).toEqual([expect.stringMatching(/^Actualiza la tarjeta/)]);

    // Con una tarjeta vigente, ya solo queda el recordatorio normal.
    await perfil({ tarjetaVence: '2030-01' });
    await recordatorios.ejecutar(tallerId, el('03-25'));
    expect(correos).toHaveLength(2);
    expect(correos[1]!.asunto).toContain('se renueva el 28 de marzo de 2027');
  });

  it.each([{ renovacionAuto: false }, { estado: 'CANCELADO' as const }, { ipCifrada: null }])(
    'sin renovación automática (%o) avisa de que la suscripción termina',
    async (cambio) => {
      await perfil(cambio);
      await recordatorios.ejecutar(tallerId, el('03-25'));
      expect(correos).toHaveLength(0);
      await recordatorios.ejecutar(tallerId, el('03-28'));
      expect(correos.map((c) => c.asunto)).toEqual([
        expect.stringContaining('termina el 31 de marzo de 2027'),
      ]);
    },
  );

  it('no avisa con un pago en curso, gratis de por vida, suspendido o sin periodo pagado', async () => {
    const taller = (data: object) => prisma.taller.update({ where: { id: tallerId }, data });
    await taller({ exentoCobro: true });
    await recordatorios.ejecutar(tallerId, el('03-25'));
    await taller({ exentoCobro: false, estado: 'SUSPENDIDO' });
    await recordatorios.ejecutar(tallerId, el('03-25'));
    await taller({ estado: 'ACTIVO' });

    const enCurso = await prisma.cobro.create({
      data: {
        tallerId,
        periodoInicio: FIN,
        periodoFin: new Date('2027-04-30T11:00:00.000Z'),
        plan: 'TALLER',
        valorCop: 5000,
        intento: 1,
        bill: 'RECORDATORIO-EN-CURSO',
      },
    });
    await recordatorios.ejecutar(tallerId, el('03-25'));
    await prisma.cobro.delete({ where: { id: enCurso.id } });

    await prisma.periodoPagado.deleteMany({ where: { tallerId } });
    await recordatorios.ejecutar(tallerId, el('03-25'));
    expect(correos).toHaveLength(0);
    expect(await enCola()).toBe(0);
  });

  it('si el correo falla lo intenta al día siguiente sin repetir el de Telegram', async () => {
    fallaCorreo = true;
    await recordatorios.ejecutar(tallerId, el('03-25'));
    fallaCorreo = false;
    await recordatorios.ejecutar(tallerId, el('03-26'));
    expect(correos).toHaveLength(1);
    expect(await enCola()).toBe(1);
  });

  it.each([
    ['2027-03-31T11:00:00.000Z', '03-28'],
    ['2027-03-31T15:00:00.000Z', '03-29'],
  ])('el cobro corre el día anunciado (pagado hasta %s)', async (fin, dia) => {
    await prisma.periodoPagado.updateMany({ where: { tallerId }, data: { fin: new Date(fin) } });
    const programador = app.get(ProgramadorCobros);
    cobrar.mockResolvedValue({ estado: 'DESCONOCIDO' });
    const suyos = () => cobrar.mock.calls.filter(([c]) => c.tallerId === tallerId).length;
    const anterior = new Date(el(dia).getTime() - 86_400_000);

    await programador.correrSiToca(anterior);
    expect(suyos()).toBe(0);
    expect(correos.find((c) => c.para === `admin@${SLUG}.example`)?.asunto).toContain(
      `se renueva el ${Number(dia.slice(3))} de marzo`,
    );
    await programador.correrSiToca(el(dia));
    expect(suyos()).toBe(1);
  });

  it('sale en la corrida diaria, sin cobrar, y queda en el historial del panel', async () => {
    const programador = app.get(ProgramadorCobros);
    await programador.correrSiToca(el('03-25'));
    expect(correos.filter((c) => c.para === `admin@${SLUG}.example`)).toHaveLength(1);
    expect(cobrar).not.toHaveBeenCalled();

    const historial = app.get<HistorialPanelPlataforma>(HISTORIAL_PANEL_PLATAFORMA);
    const { filas } = await historial.avisos(tallerId, 1);
    expect(filas).toContainEqual(
      expect.objectContaining({ tipo: 'RENOVACION', bill: null, canales: ['TALLER', 'TELEGRAM'] }),
    );
  });
});
