import { EnviarAvisosPago } from '../src/modules/cobros/infrastructure/enviar-avisos-pago.js';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Cifrador, EnviadorCorreo, Reloj } from '../src/shared/domain/index.js';
import { CIFRADOR, ENVIADOR_CORREO, RELOJ } from '../src/shared/domain/index.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  SERVICIO_CHECKOUT_SUSCRIPCION,
  type ServicioCheckoutSuscripcion,
} from '../src/modules/cobros/domain/checkout.js';
import { PASARELA_PAGO, type PasarelaPago } from '../src/modules/cobros/domain/pasarela-pago.js';
import { ProcesarRenovacion } from '../src/modules/cobros/infrastructure/procesar-renovacion.js';
import { ProgramadorCobros } from '../src/modules/cobros/infrastructure/programador-cobros.js';
import { ENV, type Env, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const SLUG = 'renovacion-programada';
const AHORA = new Date('2027-03-01T12:00:00.000Z');
const DIA = 86_400_000;

const CONTACTO = {
  direccion: 'Calle 10 # 5-20',
  departamento: 'Antioquia',
  ciudad: 'Medellín',
  celular: '3001234567',
  telefono: null,
};

describe('Renovación automática (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let renovar: ProcesarRenovacion;
  let pasarela: PasarelaPago;
  const correos: Parameters<EnviadorCorreo['enviar']>[0][] = [];
  const cifrador: Cifrador = {
    cifrar: (valor) => `c:${valor}`,
    descifrar: (valor) => valor.slice(2),
    huellaTelefono: (valor) => valor,
  };

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    pasarela = {
      preparar: vi.fn(),
      crearCliente: vi.fn(),
      consultar: vi.fn(),
      cobrar: vi.fn(),
    };
    const env = {
      ...loadEnv(process.env),
      PAYMENTS_PROVIDER: 'pagosim',
      // Con `get` una prueba puede cambiar el modo.
      get PAGOSIM_TEST() {
        return true;
      },
      PAGOSIM_PUBLIC_KEY: 'publica-pruebas',
      PAGOSIM_PRIVATE_KEY: 'privada-pruebas',
      PAGOSIM_P_CUST_ID_CLIENTE: 'cust-pruebas',
      PAGOSIM_P_KEY: 'pkey-pruebas',
      PAYMENTS_PUBLIC_BASE_URL: 'https://checkout.example.test',
      APP_URL: 'https://checkout.example.test',
    };
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(PASARELA_PAGO)
      .useValue(pasarela)
      .overrideProvider(CIFRADOR)
      .useValue(cifrador)
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: async (correo: Parameters<EnviadorCorreo['enviar']>[0]) =>
          void correos.push(correo),
      })
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaPlataforma);
    renovar = app.get(ProcesarRenovacion);
  });

  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE periodo_pagado, cobro, perfil_cobro CASCADE`;
    await prisma.$executeRaw`TRUNCATE tarea_diaria`;
    await prisma.$executeRaw`TRUNCATE usuario, cliente, moto, orden, pago, bahia, repuesto, auditoria, outbox CASCADE`;
    vi.mocked(pasarela.cobrar).mockReset();
    vi.mocked(pasarela.consultar).mockReset();
    correos.length = 0;
  });

  async function preparar() {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: {
        exentoCobro: false,
        gratisHasta: null,
        pruebaHasta: null,
        precioMensualEspecialCop: null,
        plan: 'PRO',
        planSiguiente: null,
        estado: 'ACTIVO',
      },
    });
    const perfil = await prisma.perfilCobro.create({
      data: {
        tallerId: taller.tallerId,
        pagosimClienteId: `pagosim-${taller.tallerId}`,
        tokenCifrado: 'c:token-prueba',
        nombre: 'Ana',
        apellido: 'Paz',
        email: 'ana@example.com',
        tipoDocumento: 'CC',
        documentoCifrado: 'c:12345678',
        ipCifrada: 'c:203.0.113.10',
        contactoCifrado: `c:${JSON.stringify(CONTACTO)}`,
      },
    });
    const fin = new Date(AHORA.getTime() + 3 * DIA);
    const inicio = new Date(fin.getTime() - 31 * DIA);
    const cobro = await prisma.cobro.create({
      data: {
        tallerId: taller.tallerId,
        periodoInicio: inicio,
        periodoFin: fin,
        plan: 'TALLER',
        valorCop: 119_000,
        intento: 1,
        estado: 'APROBADO',
        bill: `TLB-previo-${taller.tallerId}`,
      },
    });
    await prisma.periodoPagado.create({
      data: { tallerId: taller.tallerId, cobroId: cobro.id, inicio, fin, plan: 'TALLER' },
    });
    return { taller, perfil, inicio, fin };
  }

  it.each([
    ['no es JSON', 'c:{Calle 10'],
    ['ya no cumple el esquema', 'c:{"direccion":"Calle 10","departamento":"Otro"}'],
  ])(
    'si el contacto guardado %s, cobra sin él y no lo registra',
    async (_caso, contactoCifrado) => {
      const { taller } = await preparar();
      await prisma.perfilCobro.update({
        where: { tallerId: taller.tallerId },
        data: { contactoCifrado },
      });
      const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      vi.mocked(pasarela.cobrar).mockResolvedValue({
        estado: 'PENDIENTE',
        refPagoSim: null,
        transaccionId: null,
        bill: null,
        monto: null,
        moneda: null,
        prueba: null,
      });

      await renovar.ejecutar(taller.tallerId, AHORA);

      const avisos = JSON.stringify(aviso.mock.calls);
      aviso.mockRestore();
      expect(vi.mocked(pasarela.cobrar).mock.calls[0]?.[0].contacto).toBeNull();
      expect(avisos).toContain('contacto guardado');
      expect(avisos).not.toContain('Calle');
    },
  );

  it('cobra tres días antes del vencimiento, aplica un solo periodo y manda recibo', async () => {
    const { taller } = await preparar();
    const creado: { ip?: string; bill?: string; valorCop?: number } = {};
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => {
      Object.assign(creado, {
        ip: solicitud.ip,
        bill: solicitud.bill,
        valorCop: solicitud.valorCop,
      });
      return {
        estado: 'APROBADO',
        refPagoSim: 'ref-renovacion',
        transaccionId: 'tx-renovacion',
        bill: solicitud.bill,
        monto: String(solicitud.valorCop),
        moneda: 'COP',
        prueba: true,
      };
    });

    await renovar.ejecutar(taller.tallerId, AHORA);
    await renovar.ejecutar(taller.tallerId, AHORA);

    expect(vi.mocked(pasarela.cobrar).mock.calls[0]?.[0].contacto).toEqual(CONTACTO);
    expect(creado).toEqual({
      ip: '203.0.113.10',
      bill: expect.stringMatching(/^TLB-/),
      valorCop: 199_000,
    });
    await expect(prisma.cobro.count({ where: { tallerId: taller.tallerId } })).resolves.toBe(2);
    await expect(
      prisma.periodoPagado.count({ where: { tallerId: taller.tallerId } }),
    ).resolves.toBe(2);
    await expect(
      prisma.perfilCobro.findUnique({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({ estado: 'ACTIVO' });
    await app.get(EnviarAvisosPago).ejecutar(taller.tallerId, AHORA);
    const renovado = await prisma.cobro.findFirstOrThrow({
      where: { refPagoSim: 'ref-renovacion' },
    });
    expect(correos.filter(({ texto }) => texto.includes(renovado.bill))).toHaveLength(1);
  });

  it('un pago manual rechazado antes de tiempo no frena la renovación, que cobra una sola vez', async () => {
    const { taller, fin } = await preparar();
    const { tallerId } = taller;
    await prisma.cobro.create({
      data: {
        tallerId,
        periodoInicio: fin,
        periodoFin: new Date(fin.getTime() + 31 * DIA),
        plan: 'TALLER',
        valorCop: 119_000,
        intento: 1,
        estado: 'RECHAZADO',
        bill: `TLB-manual-${tallerId}`,
        creadoEn: new Date(AHORA.getTime() - 5 * DIA),
      },
    });
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
      estado: 'PENDIENTE',
      refPagoSim: `ref-${solicitud.bill}`,
      transaccionId: null,
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
    }));

    await renovar.ejecutar(tallerId, new Date(AHORA.getTime() - DIA));
    expect(pasarela.cobrar).not.toHaveBeenCalled();

    await renovar.ejecutar(tallerId, AHORA);
    expect(pasarela.cobrar).toHaveBeenCalledWith(expect.objectContaining({ valorCop: 199_000 }));

    // El webhook rechaza sin programar reintento: no debe cobrarse de nuevo cada día.
    await prisma.cobro.updateMany({
      where: { tallerId, estado: 'PENDIENTE' },
      data: { estado: 'RECHAZADO', creadoEn: AHORA },
    });
    await renovar.ejecutar(tallerId, new Date(AHORA.getTime() + DIA));
    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  const manual = (tallerId: string, inicio: Date, datos: object = {}) =>
    prisma.cobro.create({
      data: {
        tallerId,
        periodoInicio: inicio,
        periodoFin: new Date(inicio.getTime() + 31 * DIA),
        plan: 'TALLER',
        valorCop: 119_000,
        intento: 1,
        estado: 'RECHAZADO',
        bill: `TLB-manual-${tallerId}`,
        creadoEn: new Date(AHORA.getTime() - 5 * DIA),
        ...datos,
      },
    });
  const responde = (estado: 'PENDIENTE' | 'RECHAZADO') =>
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
      estado,
      refPagoSim: `ref-${solicitud.bill}`,
      transaccionId: `tx-${solicitud.bill}`,
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
    }));

  it('un pago manual de un periodo posterior no oculta la renovación pendiente', async () => {
    const { taller, fin } = await preparar();
    await manual(taller.tallerId, new Date(fin.getTime() + 30 * DIA));
    responde('PENDIENTE');
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'DESCONOCIDO',
      refPagoSim: null,
      transaccionId: null,
      bill: null,
      monto: null,
      moneda: null,
      prueba: null,
    });

    for (const dia of [0, 1, 4, 5])
      await renovar.ejecutar(taller.tallerId, new Date(AHORA.getTime() + dia * DIA));

    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  it('un pago manual con reintento anotado no adelanta la renovación', async () => {
    const { taller, fin } = await preparar();
    await manual(taller.tallerId, fin, {
      proximoReintento: new Date(AHORA.getTime() - 4 * DIA),
    });
    responde('PENDIENTE');

    await renovar.ejecutar(taller.tallerId, new Date(AHORA.getTime() - 2 * DIA));
    expect(pasarela.cobrar).not.toHaveBeenCalled();

    await renovar.ejecutar(taller.tallerId, AHORA);
    expect(pasarela.cobrar).toHaveBeenCalledWith(expect.objectContaining({ valorCop: 199_000 }));
  });

  it('un pago manual rechazado durante la prueba no frena la renovación al terminarla', async () => {
    const { taller, fin } = await preparar();
    const pruebaHasta = new Date(fin.getTime() + 10 * DIA);
    await prisma.taller.update({ where: { id: taller.tallerId }, data: { pruebaHasta } });
    await manual(taller.tallerId, pruebaHasta, { creadoEn: new Date(fin.getTime() + 5 * DIA) });
    responde('PENDIENTE');

    await renovar.ejecutar(taller.tallerId, new Date(pruebaHasta.getTime() + DIA));

    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  it('si la renovación llega tarde tras un pago manual rechazado, no cobra días que ya pasaron', async () => {
    const { taller, fin } = await preparar();
    const { tallerId } = taller;
    await prisma.cobro.create({
      data: {
        tallerId,
        periodoInicio: fin,
        periodoFin: new Date(fin.getTime() + 31 * DIA),
        plan: 'TALLER',
        valorCop: 119_000,
        intento: 1,
        estado: 'RECHAZADO',
        bill: `TLB-manual-${tallerId}`,
        creadoEn: new Date(AHORA.getTime() - 5 * DIA),
      },
    });
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
      estado: 'RECHAZADO',
      refPagoSim: `ref-${solicitud.bill}`,
      transaccionId: `tx-${solicitud.bill}`,
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
    }));
    const tarde = new Date(fin.getTime() + 40 * DIA);

    await renovar.ejecutar(tallerId, tarde);
    await renovar.ejecutar(tallerId, tarde);

    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
    const nuevo = await prisma.cobro.findFirstOrThrow({
      where: { tallerId, periodoInicio: { gt: fin } },
    });
    expect(nuevo).toMatchObject({ periodoInicio: tarde, intento: 1 });
  });

  it('mantiene el periodo pagado y el importe de un cobro iniciado ante un cambio de condiciones', async () => {
    const { taller, inicio, fin } = await preparar();
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
      estado: 'PENDIENTE',
      refPagoSim: `ref-${solicitud.bill}`,
      transaccionId: null,
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
    }));
    await renovar.ejecutar(taller.tallerId, AHORA);
    const pendiente = await prisma.cobro.findFirstOrThrow({
      where: { tallerId: taller.tallerId, estado: 'PENDIENTE' },
    });
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: { precioMensualEspecialCop: 159_000 },
    });
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: `ref-${pendiente.bill}`,
      transaccionId: 'tx-cambio-condiciones',
      bill: pendiente.bill,
      monto: '199000',
      moneda: 'COP',
      prueba: true,
    });
    await renovar.ejecutar(taller.tallerId, AHORA);
    await expect(prisma.cobro.findUnique({ where: { id: pendiente.id } })).resolves.toMatchObject({
      estado: 'APROBADO',
      plan: 'PRO',
      valorCop: 199000,
      periodoInicio: fin,
    });
    await expect(
      prisma.periodoPagado.findFirst({ where: { tallerId: taller.tallerId, inicio } }),
    ).resolves.toMatchObject({ fin, plan: 'TALLER' });
    await renovar.ejecutar(taller.tallerId, new Date(pendiente.periodoFin.getTime() - 3 * DIA));
    expect(pasarela.cobrar).toHaveBeenLastCalledWith(
      expect.objectContaining({ valorCop: 159_000 }),
    );
  });

  it('un cambio de catálogo y un plan programado respetan el cobro en curso y rigen en el siguiente', async () => {
    const { taller, inicio, fin } = await preparar();
    const { tallerId } = taller;
    const responder = (estado: 'PENDIENTE' | 'APROBADO') =>
      vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
        estado,
        refPagoSim: `ref-${solicitud.bill}`,
        transaccionId: `tx-${solicitud.bill}`,
        bill: solicitud.bill,
        monto: String(solicitud.valorCop),
        moneda: 'COP',
        prueba: true,
      }));
    responder('PENDIENTE');
    await renovar.ejecutar(tallerId, AHORA);
    const enCurso = await prisma.cobro.findFirstOrThrow({
      where: { tallerId, estado: 'PENDIENTE' },
    });
    const original = await prisma.catalogoPlan.findUniqueOrThrow({ where: { plan: 'BASICO' } });
    try {
      await prisma.catalogoPlan.update({
        where: { plan: 'BASICO' },
        data: { precioMensualCop: 75_000, usuarios: 3 },
      });
      await prisma.taller.update({ where: { id: tallerId }, data: { planSiguiente: 'BASICO' } });
      vi.mocked(pasarela.consultar).mockResolvedValue({
        estado: 'APROBADO',
        refPagoSim: `ref-${enCurso.bill}`,
        transaccionId: 'tx-en-curso',
        bill: enCurso.bill,
        monto: '199000',
        moneda: 'COP',
        prueba: true,
      });
      await renovar.ejecutar(tallerId, AHORA);
      await expect(
        prisma.periodoPagado.findFirst({ where: { cobroId: enCurso.id } }),
      ).resolves.toMatchObject({
        plan: 'PRO',
        inicio: fin,
        condiciones: { plan: 'PRO', usuarios: null },
      });
      await expect(
        prisma.periodoPagado.findFirst({ where: { tallerId, inicio } }),
      ).resolves.toMatchObject({ fin, plan: 'TALLER' });
      await expect(prisma.taller.findUnique({ where: { id: tallerId } })).resolves.toMatchObject({
        plan: 'PRO',
        planSiguiente: 'BASICO',
      });

      responder('APROBADO');
      await renovar.ejecutar(tallerId, new Date(enCurso.periodoFin.getTime() - 3 * DIA));
      expect(pasarela.cobrar).toHaveBeenLastCalledWith(
        expect.objectContaining({ valorCop: 75_000 }),
      );
      await expect(
        prisma.periodoPagado.findFirst({ where: { tallerId, inicio: enCurso.periodoFin } }),
      ).resolves.toMatchObject({ plan: 'BASICO', condiciones: { plan: 'BASICO', usuarios: 3 } });
      await expect(prisma.taller.findUnique({ where: { id: tallerId } })).resolves.toMatchObject({
        plan: 'BASICO',
        planSiguiente: null,
      });
    } finally {
      await prisma.catalogoPlan.update({ where: { plan: 'BASICO' }, data: original });
    }
  });

  it('espera hasta que venza la gratuidad temporal para iniciar una renovación', async () => {
    const { taller, fin } = await preparar();
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: { gratisHasta: fin },
    });
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
      estado: 'PENDIENTE',
      refPagoSim: null,
      transaccionId: null,
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
    }));
    await renovar.ejecutar(taller.tallerId, AHORA);
    expect(pasarela.cobrar).not.toHaveBeenCalled();
    await renovar.ejecutar(taller.tallerId, fin);
    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  it('registra el reintento un día después del rechazo y deja el perfil en mora al agotarlos', async () => {
    const { taller } = await preparar();
    vi.mocked(pasarela.cobrar).mockImplementation(async (solicitud) => ({
      estado: 'RECHAZADO',
      refPagoSim: `ref-${solicitud.bill}`,
      transaccionId: `tx-${solicitud.bill}`,
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
    }));

    await renovar.ejecutar(taller.tallerId, AHORA);
    const primerIntento = await prisma.cobro.findFirst({
      where: { tallerId: taller.tallerId, estado: 'RECHAZADO' },
    });
    expect(primerIntento?.proximoReintento?.getTime()).toBe(AHORA.getTime() + DIA);
    await renovar.ejecutar(taller.tallerId, AHORA);
    expect(await prisma.cobro.count({ where: { tallerId: taller.tallerId } })).toBe(2);

    const segundoIntentoEn = new Date(AHORA.getTime() + DIA);
    await renovar.ejecutar(taller.tallerId, segundoIntentoEn);
    const segundoIntento = await prisma.cobro.findFirst({
      where: { tallerId: taller.tallerId, intento: 2 },
    });
    expect(segundoIntento?.proximoReintento?.getTime()).toBe(segundoIntentoEn.getTime() + 3 * DIA);
    const tercerIntentoEn = new Date(segundoIntentoEn.getTime() + 3 * DIA);
    await renovar.ejecutar(taller.tallerId, tercerIntentoEn);
    await expect(
      prisma.perfilCobro.findUnique({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject({ estado: 'EN_MORA' });
    // El reloj de la prueba va adelantado: los cobros deben caer dentro de la ventana de avisos.
    await prisma.cobro.updateMany({
      where: { tallerId: taller.tallerId },
      data: { creadoEn: tercerIntentoEn },
    });
    await app.get(EnviarAvisosPago).ejecutar(taller.tallerId, tercerIntentoEn);
    expect(
      correos.filter((correo) => correo.asunto === 'No pudimos completar tu pago de TallerLab'),
    ).toHaveLength(3);
  });

  it('un rechazo sin factura programa el reintento en vez de quedar pendiente', async () => {
    const { taller } = await preparar();
    vi.mocked(pasarela.cobrar).mockResolvedValue({
      estado: 'FALLIDO',
      refPagoSim: null,
      transaccionId: null,
      bill: null,
      monto: null,
      moneda: null,
      prueba: null,
    });

    await renovar.ejecutar(taller.tallerId, AHORA);

    await expect(
      prisma.cobro.findFirst({ where: { tallerId: taller.tallerId, estado: 'FALLIDO' } }),
    ).resolves.toMatchObject({ proximoReintento: new Date(AHORA.getTime() + DIA) });
  });

  it('una renovación cobrada en modo pruebas queda fallida y se reintenta', async () => {
    const { taller } = await preparar();
    vi.mocked(pasarela.cobrar).mockImplementation(async ({ bill, valorCop }) => ({
      estado: 'APROBADO',
      refPagoSim: 'ref-prueba',
      transaccionId: 'tx-prueba',
      bill,
      monto: String(valorCop),
      moneda: 'COP',
      prueba: true,
    }));
    const modo = vi.spyOn(app.get<Env>(ENV), 'PAGOSIM_TEST', 'get').mockReturnValue(false);
    try {
      await renovar.ejecutar(taller.tallerId, AHORA);
    } finally {
      modo.mockRestore();
    }
    await expect(
      prisma.cobro.findFirstOrThrow({ where: { refPagoSim: 'ref-prueba' } }),
    ).resolves.toMatchObject({
      estado: 'FALLIDO',
      proximoReintento: new Date(AHORA.getTime() + DIA),
    });
    await expect(prisma.periodoPagado.count()).resolves.toBe(1);
  });

  it('una respuesta pendiente sin referencia conserva la que trajo el webhook', async () => {
    const { taller } = await preparar();
    vi.mocked(pasarela.cobrar).mockImplementation(async ({ bill, valorCop }) => {
      await prisma.cobro.update({ where: { bill }, data: { refPagoSim: 'ref-webhook' } });
      return {
        estado: 'PENDIENTE',
        refPagoSim: null,
        transaccionId: null,
        bill,
        monto: String(valorCop),
        moneda: 'COP',
        prueba: true,
      };
    });

    await renovar.ejecutar(taller.tallerId, AHORA);

    await expect(
      prisma.cobro.findFirst({ where: { tallerId: taller.tallerId, estado: 'PENDIENTE' } }),
    ).resolves.toMatchObject({ refPagoSim: 'ref-webhook' });
  });

  it('reclama la tarea diaria una vez después de las 7:00 a. m. de Colombia', async () => {
    const programador = app.get(ProgramadorCobros);
    const antesDeLasSiete = new Date('2027-03-01T11:59:00.000Z');

    await expect(programador.correrSiToca(antesDeLasSiete)).resolves.toBe(false);
    await expect(programador.correrSiToca(AHORA)).resolves.toBe(true);
    await expect(programador.correrSiToca(AHORA)).resolves.toBe(false);
  });

  it.each([
    [1, new Date(AHORA.getTime() + DIA), 'ACTIVO'],
    [3, null, 'EN_MORA'],
  ] as const)(
    'una renovación retenida y rechazada después conserva el reintento (intento %i)',
    async (intento, proximoReintento, estadoPerfil) => {
      const { taller, fin } = await preparar();
      const { tallerId } = taller;
      const cobro = await prisma.cobro.create({
        data: {
          tallerId,
          periodoInicio: fin,
          periodoFin: new Date(fin.getTime() + 31 * DIA),
          plan: 'PRO',
          valorCop: 199_000,
          intento,
          bill: 'TLB-renovacion-retenida',
          refPagoSim: 'ref-retenida',
          transaccionId: 'tx-retenida',
          creadoEn: AHORA,
        },
      });
      vi.mocked(pasarela.consultar).mockResolvedValue({
        estado: 'RECHAZADO',
        refPagoSim: 'ref-retenida',
        transaccionId: '000000',
        bill: cobro.bill,
        monto: '199000',
        moneda: 'COP',
        prueba: true,
      });
      const reloj = vi.spyOn(app.get<Reloj>(RELOJ), 'ahora').mockReturnValue(AHORA);

      await app
        .get<ServicioCheckoutSuscripcion>(SERVICIO_CHECKOUT_SUSCRIPCION)
        .conciliarPendientes();
      reloj.mockRestore();

      await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
        estado: 'RECHAZADO',
        proximoReintento,
      });
      await expect(prisma.perfilCobro.findUnique({ where: { tallerId } })).resolves.toMatchObject({
        estado: estadoPerfil,
      });
    },
  );

  it('no intenta cobrar un perfil antiguo que no tiene IP de facturación cifrada', async () => {
    const { taller } = await preparar();
    await prisma.perfilCobro.update({
      where: { tallerId: taller.tallerId },
      data: { ipCifrada: null },
    });

    await renovar.ejecutar(taller.tallerId, AHORA);

    expect(pasarela.cobrar).not.toHaveBeenCalled();
    await expect(prisma.cobro.count({ where: { tallerId: taller.tallerId } })).resolves.toBe(1);
  });

  it('consulta una factura pendiente y no crea otro intento si PagoSim sigue sin resolverla', async () => {
    const { taller, fin } = await preparar();
    const periodoFin = new Date(fin.getTime() + 31 * DIA);
    await prisma.cobro.create({
      data: {
        tallerId: taller.tallerId,
        periodoInicio: fin,
        periodoFin,
        plan: 'PRO',
        valorCop: 199_000,
        intento: 1,
        bill: 'TLB-renovacion-pendiente',
        refPagoSim: 'ref-pendiente',
        transaccionId: 'tx-pendiente',
      },
    });
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'DESCONOCIDO',
      refPagoSim: null,
      transaccionId: null,
      bill: null,
      monto: null,
      moneda: null,
      prueba: null,
    });

    await renovar.ejecutar(taller.tallerId, AHORA);

    expect(pasarela.consultar).toHaveBeenCalledWith('ref-pendiente');
    expect(pasarela.cobrar).not.toHaveBeenCalled();
    await expect(prisma.cobro.count({ where: { tallerId: taller.tallerId } })).resolves.toBe(2);
  });
});
