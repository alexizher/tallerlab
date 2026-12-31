import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { PASARELA_PAGO, type PasarelaPago } from '../src/modules/cobros/domain/pasarela-pago.js';
import {
  SERVICIO_CHECKOUT_SUSCRIPCION,
  type ServicioCheckoutSuscripcion,
} from '../src/modules/cobros/domain/checkout.js';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../src/shared/domain/index.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { EnviarAvisosPago } from '../src/modules/cobros/infrastructure/enviar-avisos-pago.js';
import { ProgramadorCobros } from '../src/modules/cobros/infrastructure/programador-cobros.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const AHORA = new Date('2027-03-01T08:00:00Z');
type Correo = Parameters<EnviadorCorreo['enviar']>[0];
describe('Avisos de pago persistidos', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let avisos: EnviarAvisosPago;
  let tallerId: string;
  const correos: Correo[] = [];
  let fallaInterno = false;
  const pasarela: PasarelaPago = {
    preparar: vi.fn(),
    crearCliente: vi
      .fn()
      .mockResolvedValue({ clienteId: 'cliente', marca: 'visa', ultimosCuatro: '1234' }),
    consultar: vi.fn(),
    cobrar: vi.fn(),
  };
  const env = {
    ...loadEnv(process.env),
    TELEGRAM_BOT_TOKEN: '',
    CORREO_AVISOS_PLATAFORMA: 'pagos@example.com',
    APP_URL: 'https://tallerlab.example',
    APP_URL_POR_TALLER: true,
    PAGOSIM_TEST: true,
    PAGOSIM_P_CUST_ID_CLIENTE: 'cust-pruebas',
    PAGOSIM_P_KEY: 'llave-pruebas',
  };

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PASARELA_PAGO)
      .useValue(pasarela)
      .overrideProvider(ENV)
      .useValue(env)
      .overrideProvider(ENVIADOR_CORREO)
      .useValue({
        enviar: async (correo: Correo) => {
          if (fallaInterno && correo.para === 'pagos@example.com') throw new Error('sin servicio');
          correos.push(correo);
        },
      })
      .compile();
    app = modulo.createNestApplication<NestExpressApplication>();
    await app.init();
    prisma = app.get(PrismaPlataforma);
    avisos = app.get(EnviarAvisosPago);
  });
  afterAll(async () => {
    await app.close();
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE periodo_pagado, cobro, perfil_cobro, aviso_suscripcion CASCADE`;
    const taller = await crearTallerDePrueba(prisma, 'aviso-pago');
    tallerId = taller.tallerId;
    await prisma.taller.update({ where: { id: tallerId }, data: { exentoCobro: false } });
    correos.length = 0;
    fallaInterno = false;
    env.PAYMENTS_PROVIDER = 'off';
    env.TELEGRAM_BOT_TOKEN = '';
    env.CORREO_AVISOS_PLATAFORMA = 'pagos@example.com';
  });
  const crear = (
    estado: 'RECHAZADO' | 'FALLIDO' | 'PENDIENTE' | 'APROBADO',
    refPagoSim: string | null = null,
  ) =>
    prisma.cobro.create({
      data: {
        tallerId,
        bill: `TLB-${tallerId}`,
        estado,
        refPagoSim,
        periodoInicio: AHORA,
        periodoFin: new Date('2027-04-01T03:00:00Z'),
        plan: 'TALLER',
        valorCop: 119000,
        intento: 1,
        creadoEn: AHORA,
        razon: 'Fondos insuficientes',
      },
    });

  it('con Telegram activo salen los dos correos y un solo aviso a la cola', async () => {
    env.TELEGRAM_BOT_TOKEN = '123:pruebas';
    const cobro = await crear('RECHAZADO');
    await avisos.ejecutar(tallerId, AHORA);
    await avisos.ejecutar(tallerId, AHORA);

    expect(correos).toHaveLength(2);
    const enCola = await prisma.outbox.findMany({
      where: { tallerId, tipo: 'cobros.aviso_telegram' },
    });
    expect(enCola).toHaveLength(1);
    expect(enCola[0]?.agregadoId).toBe(cobro.id);
  });

  it('el primer checkout rechazado guarda la razón y luego avisa al taller y a plataforma', async () => {
    vi.mocked(pasarela.cobrar).mockImplementationOnce(async (solicitud) => ({
      estado: 'RECHAZADO',
      refPagoSim: 'ref-inicial',
      transaccionId: 'tx-inicial',
      bill: solicitud.bill,
      monto: String(solicitud.valorCop),
      moneda: 'COP',
      prueba: true,
      razon: 'Tarjeta bloqueada',
    }));
    const checkout = app.get<ServicioCheckoutSuscripcion>(SERVICIO_CHECKOUT_SUSCRIPCION);
    await expect(
      checkout.ejecutar({
        tallerId,
        tokenTarjeta: 'token-prueba',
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
        ip: '127.0.0.1',
        urlRespuesta: 'https://aviso-pago.tallerlab.example/taller/suscripcion',
        coberturaHasta: null,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(await prisma.cobro.findFirst({ where: { tallerId } })).toMatchObject({
      estado: 'RECHAZADO',
      razon: 'Tarjeta bloqueada',
    });
    await avisos.ejecutar(tallerId, new Date());
    expect(correos).toHaveLength(2);
    expect(correos.every((correo) => correo.texto.includes('Tarjeta bloqueada'))).toBe(true);
  });

  it('la confirmación firmada conserva la razón canónica y su repetición no duplica avisos', async () => {
    const cobro = await crear('PENDIENTE');
    env.PAYMENTS_PROVIDER = 'pagosim';
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'RECHAZADO',
      refPagoSim: 'ref-confirmada',
      transaccionId: 'tx-confirmada',
      bill: cobro.bill,
      monto: '119000',
      moneda: 'COP',
      prueba: true,
      razon: 'Tarjeta vencida',
    });
    const firma = createHash('sha256')
      .update('cust-pruebas^llave-pruebas^ref-confirmada^tx-confirmada^119000^COP')
      .digest('hex');
    const confirmacion = {
      bill: cobro.bill,
      refPagoSim: 'ref-confirmada',
      transaccionId: 'tx-confirmada',
      monto: '119000',
      moneda: 'COP',
      prueba: true,
      firma,
    };
    const checkout = app.get<ServicioCheckoutSuscripcion>(SERVICIO_CHECKOUT_SUSCRIPCION);
    await checkout.confirmarPagoSim(confirmacion);
    await avisos.ejecutar(tallerId, AHORA);
    await checkout.confirmarPagoSim(confirmacion);
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(2);
    expect(correos.every((correo) => correo.texto.includes('Tarjeta vencida'))).toBe(true);
    expect(await prisma.periodoPagado.count({ where: { tallerId } })).toBe(0);
  });

  it.each(['RECHAZADO', 'FALLIDO'] as const)(
    'envía %s una sola vez por canal incluso con concurrencia',
    async (estado) => {
      await crear(estado);
      await Promise.all([avisos.ejecutar(tallerId, AHORA), avisos.ejecutar(tallerId, AHORA)]);
      await avisos.ejecutar(tallerId, AHORA);
      expect(correos).toHaveLength(2);
      expect(correos.map((c) => c.para).sort()).toEqual([
        'admin@aviso-pago.example',
        'pagos@example.com',
      ]);
      for (const correo of correos) {
        expect(correo.texto).toContain('Fondos insuficientes');
        expect(correo.texto).toContain('https://aviso-pago.tallerlab.example/taller/suscripcion');
        expect(correo.texto).toContain('https://wa.me/573000000000');
      }
    },
  );
  it('reintenta solo el canal que falló', async () => {
    await crear('RECHAZADO');
    fallaInterno = true;
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(1);
    fallaInterno = false;
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(2);
    expect(await prisma.avisoCobro.count({ where: { cobro: { tallerId } } })).toBe(2);
  });
  it('un pendiente confirmado recibe aviso y un solo recordatorio tras dos horas', async () => {
    await crear('PENDIENTE', 'ref-pendiente');
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(2);
    await avisos.ejecutar(tallerId, new Date(AHORA.getTime() + 7200000));
    await avisos.ejecutar(tallerId, new Date(AHORA.getTime() + 10800000));
    expect(correos).toHaveLength(2);
    expect(correos[0]!.texto).toContain('No envíes otro pago');
    expect(correos.every((c) => !c.asunto.includes('sigue sin terminar'))).toBe(true);
  });
  it('ignora cobros históricos de más de siete días', async () => {
    await prisma.cobro.update({
      where: { id: (await crear('RECHAZADO')).id },
      data: { creadoEn: new Date(AHORA.getTime() - 7 * 86_400_000 - 1) },
    });
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(0);
    expect(await prisma.avisoCobro.count()).toBe(0);
  });
  it('no avisa a ningún canal si el periodo ya está cubierto', async () => {
    const cobro = await crear('RECHAZADO');
    const pagado = await prisma.cobro.create({
      data: {
        tallerId,
        bill: `${cobro.bill}-ok`,
        estado: 'APROBADO',
        periodoInicio: cobro.periodoInicio,
        periodoFin: cobro.periodoFin,
        intento: 2,
        plan: cobro.plan,
        valorCop: cobro.valorCop,
      },
    });
    await prisma.periodoPagado.create({
      data: {
        tallerId,
        cobroId: pagado.id,
        inicio: cobro.periodoInicio,
        fin: cobro.periodoFin,
        plan: cobro.plan,
      },
    });
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(0);
  });
  it('no avisa si el cobro se aprueba durante el recorrido', async () => {
    const cobro = await crear('RECHAZADO');
    const original = prisma.cobro.findMany.bind(prisma.cobro);
    const espia = vi.spyOn(prisma.cobro, 'findMany').mockImplementationOnce(((args: never) =>
      original(args).then(async (filas) => {
        await prisma.cobro.update({ where: { id: cobro.id }, data: { estado: 'APROBADO' } });
        return filas;
      })) as never);
    await avisos.ejecutar(tallerId, AHORA);
    espia.mockRestore();
    expect(correos).toHaveLength(0);
    expect(await prisma.avisoCobro.count()).toBe(0);
  });
  it('un rechazo con reintento futuro lo informa y sin reintento avisa de la mora', async () => {
    const cobro = await crear('RECHAZADO');
    await prisma.cobro.update({
      where: { id: cobro.id },
      data: { proximoReintento: new Date('2027-03-05T15:00:00Z') },
    });
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos[0]!.texto).toContain('Reintentaremos el cobro el 5 de marzo de 2027.');
    correos.length = 0;
    await prisma.avisoCobro.deleteMany({});
    await prisma.cobro.update({ where: { id: cobro.id }, data: { proximoReintento: null } });
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos[0]!.texto).toContain('No haremos otro intento automático');
  });
  it('un checkout incierto se recuerda a las dos horas y al aprobarse solo avisa eso', async () => {
    const cobro = await crear('PENDIENTE');
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(0);
    await avisos.ejecutar(tallerId, new Date(AHORA.getTime() + 7200000));
    expect(correos).toHaveLength(2);
    await prisma.cobro.update({
      where: { id: cobro.id },
      data: { estado: 'APROBADO', aplicadoEn: AHORA },
    });
    correos.length = 0;
    await avisos.ejecutar(tallerId, new Date(AHORA.getTime() + 10800000));
    await avisos.ejecutar(tallerId, new Date(AHORA.getTime() + 10800000));
    expect(correos).toHaveLength(2);
    expect(correos.map((c) => c.asunto).sort()).toEqual([
      expect.stringMatching(/^Pago aprobado: /),
      expect.stringMatching(/ ya está activo en TallerLab$/),
    ]);
  });
  it('un pago aprobado días después avisa al administrador con la cobertura que quedó', async () => {
    const cobro = await crear('PENDIENTE', 'ref-pendiente');
    await avisos.ejecutar(tallerId, AHORA);
    correos.length = 0;
    const aprobadoEn = new Date(AHORA.getTime() + 10 * 86_400_000);
    await prisma.cobro.update({
      where: { id: cobro.id },
      data: { estado: 'APROBADO', aplicadoEn: aprobadoEn },
    });
    await prisma.periodoPagado.create({
      data: {
        tallerId,
        cobroId: cobro.id,
        inicio: cobro.periodoFin,
        fin: new Date('2027-05-01T15:00:00Z'),
        plan: cobro.plan,
      },
    });
    await avisos.ejecutar(tallerId, aprobadoEn);
    await avisos.ejecutar(tallerId, aprobadoEn);
    expect(correos.filter((c) => c.para === 'admin@aviso-pago.example')).toEqual([
      expect.objectContaining({
        asunto: expect.stringContaining('ya está activo en TallerLab'),
        texto: expect.stringContaining('activa hasta el 1 de mayo de 2027'),
      }),
    ]);
  });
  it('da la bienvenida solo con el primer pago; la renovación lleva el aviso corto', async () => {
    const aprobar = async (dias: number) => {
      const cobro = await crear('PENDIENTE');
      const aplicadoEn = new Date(AHORA.getTime() + dias * 86_400_000);
      await prisma.cobro.update({
        where: { id: cobro.id },
        data: {
          estado: 'APROBADO',
          aplicadoEn,
          periodoInicio: aplicadoEn,
          bill: `TLB-${dias}-${tallerId}`,
        },
      });
      await avisos.ejecutar(tallerId, aplicadoEn);
      return correos.filter((c) => c.para === 'admin@aviso-pago.example').at(-1);
    };
    expect((await aprobar(1))?.texto).toContain('/reservar');
    const renovacion = await aprobar(30);
    expect(renovacion?.asunto).toBe('Tu suscripción de TallerLab está activa');
    expect(renovacion?.texto).not.toContain('/reservar');
  });
  it('un pago recién aprobado se avisa sin esperar la revisión general, y una sola vez', async () => {
    const cobro = await crear('APROBADO');
    await prisma.cobro.update({ where: { id: cobro.id }, data: { aplicadoEn: AHORA } });
    const configuracion = app.get<ReturnType<typeof loadEnv>>(ENV);
    const programador = app.get(ProgramadorCobros);
    await programador.avisarAprobados(AHORA);
    expect(correos).toHaveLength(0);
    configuracion.PAYMENTS_PROVIDER = 'pagosim';
    try {
      await programador.avisarAprobados(AHORA);
      await programador.avisarAprobados(AHORA);
    } finally {
      configuracion.PAYMENTS_PROVIDER = 'off';
    }
    expect(correos.map((c) => c.para).sort()).toEqual([
      'admin@aviso-pago.example',
      'pagos@example.example',
    ]);
  });
  it('registra la omisión del correo interno y mantiene el correo del taller', async () => {
    await crear('FALLIDO');
    // La configuración opcional se representa aquí como campo ausente.
    Reflect.deleteProperty(env, 'CORREO_AVISOS_PLATAFORMA');
    const log = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('sin correo de destino'));
    env.CORREO_AVISOS_PLATAFORMA = 'pagos@example.com';
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(2);
  });
  it('respeta el taller y omite los avisos cuando ya se pagó la cobertura', async () => {
    const cobro = await crear('RECHAZADO');
    const aprobado = await prisma.cobro.create({
      data: {
        tallerId,
        bill: `${cobro.bill}-pagado`,
        estado: 'APROBADO',
        periodoInicio: cobro.periodoInicio,
        periodoFin: cobro.periodoFin,
        intento: 2,
        plan: cobro.plan,
        valorCop: cobro.valorCop,
      },
    });
    await prisma.periodoPagado.create({
      data: {
        tallerId,
        cobroId: aprobado.id,
        inicio: cobro.periodoInicio,
        fin: cobro.periodoFin,
        plan: cobro.plan,
      },
    });
    const otro = await crearTallerDePrueba(prisma, 'aviso-otro');
    await avisos.ejecutar(otro.tallerId, AHORA);
    expect(correos).toHaveLength(0);
    await avisos.ejecutar(tallerId, AHORA);
    expect(correos).toHaveLength(0);
  });
  it('el programador revisa pagos de noche con PagoSim habilitado', async () => {
    await crear('FALLIDO');
    const configuracion = app.get<ReturnType<typeof loadEnv>>(ENV);
    configuracion.PAYMENTS_PROVIDER = 'pagosim';
    try {
      expect(await app.get(ProgramadorCobros).correrSiToca(AHORA)).toBe(false);
      expect(correos).toHaveLength(2);
    } finally {
      configuracion.PAYMENTS_PROVIDER = 'off';
    }
  });
});
