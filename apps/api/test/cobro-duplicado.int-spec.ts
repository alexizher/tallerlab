import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  PASARELA_PAGO,
  ErrorPasarela,
  type PasarelaPago,
  type ResultadoPasarela,
  type SolicitudCobro,
} from '../src/modules/cobros/domain/pasarela-pago.js';
import { ENV, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { conTaller, crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const SLUG = 'cobro-duplicado';
const CUST_ID = 'cust-pruebas';
const P_KEY = 'pkey-pruebas';
const VALOR = 5_000;
const PRUEBA_VENCIDA = '2020-01-01T00:00:00.000Z';

const sinRespuesta: ResultadoPasarela = {
  estado: 'DESCONOCIDO',
  refPagoSim: null,
  transaccionId: null,
  bill: null,
  monto: null,
  moneda: null,
  prueba: null,
};

const aprobado = (bill: string, n = 1): ResultadoPasarela => ({
  estado: 'APROBADO',
  refPagoSim: `ref-${n}`,
  transaccionId: `tx-${n}`,
  bill,
  monto: String(VALOR),
  moneda: 'COP',
  prueba: true,
});

describe('Un taller no paga dos veces (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let pasarela: PasarelaPago;
  let taller: Awaited<ReturnType<typeof crearTallerDePrueba>>;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    pasarela = {
      preparar: vi.fn(),
      crearCliente: vi.fn(),
      cobrar: vi.fn(),
      consultar: vi.fn(),
    };
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue({
        ...loadEnv(process.env),
        PAYMENTS_PROVIDER: 'pagosim',
        PAGOSIM_TEST: true,
        PAGOSIM_P_CUST_ID_CLIENTE: CUST_ID,
        PAGOSIM_P_KEY: P_KEY,
        PAGOSIM_PUBLIC_KEY: 'publica-pruebas',
        PAGOSIM_PRIVATE_KEY: 'privada-pruebas',
        PAYMENTS_PUBLIC_BASE_URL: 'https://checkout.example.test',
      })
      .overrideProvider(PASARELA_PAGO)
      .useValue(pasarela)
      .compile();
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
    taller = await crearTallerDePrueba(prisma, SLUG);
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: {
        exentoCobro: false,
        estado: 'PRUEBA',
        pruebaHasta: new Date(PRUEBA_VENCIDA),
        precioMensualEspecialCop: VALOR,
      },
    });
    const tarjeta = { marca: 'Visa', ultimosCuatro: '4242' };
    vi.mocked(pasarela.crearCliente)
      .mockReset()
      .mockResolvedValue({ clienteId: 'cliente-1', ...tarjeta });
    vi.mocked(pasarela.cobrar).mockReset();
    vi.mocked(pasarela.consultar).mockReset();
  });

  // Cada pago llega desde otra IP para no toparse con el límite por minuto.
  let visitas = 0;
  const pagar = (coberturaHasta = PRUEBA_VENCIDA) =>
    conTaller(app.getHttpServer(), SLUG)
      .post('/cobros/checkout')
      .set('X-Forwarded-For', `10.0.0.${++visitas}`)
      .set('Authorization', taller.admin.token)
      .send({
        tokenTarjeta: 'token-1',
        tarjeta: { marca: 'visa', ultimosCuatro: '9876', vence: '2031-05' },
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
        coberturaHasta,
      });

  const confirmar = (bill: string, n = 1) => {
    vi.mocked(pasarela.consultar).mockResolvedValue(aprobado(bill, n));
    const campos = [`ref-${n}`, `tx-${n}`, String(VALOR), 'COP'];
    return conTaller(app.getHttpServer(), SLUG)
      .post('/plataforma/cobros/confirmacion')
      .send({
        x_ref_pagosim: campos[0],
        x_transaction_id: campos[1],
        x_amount: campos[2],
        x_currency_code: campos[3],
        x_signature: createHash('sha256')
          .update([CUST_ID, P_KEY, ...campos].join('^'))
          .digest('hex'),
        x_test_request: 'true',
        x_id_invoice: bill,
      });
  };

  it('con la prueba vencida, un pago sin confirmar impide iniciar otro', async () => {
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);

    await pagar().expect(200);
    await pagar().expect(409);

    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  it('tras un rechazo, paga con otra tarjeta como un cliente nuevo de PagoSim', async () => {
    vi.mocked(pasarela.cobrar).mockImplementationOnce(({ bill }: SolicitudCobro) =>
      Promise.resolve({ ...aprobado(bill), estado: 'RECHAZADO' }),
    );
    await pagar().expect(409);

    vi.mocked(pasarela.crearCliente).mockResolvedValue({
      clienteId: 'cliente-2',
      marca: 'Mastercard',
      ultimosCuatro: '5555',
    });
    vi.mocked(pasarela.cobrar).mockImplementationOnce(({ bill }: SolicitudCobro) =>
      Promise.resolve(aprobado(bill, 2)),
    );
    await pagar().expect(200);

    expect(vi.mocked(pasarela.cobrar).mock.lastCall?.[0].clienteId).toBe('cliente-2');
    expect(
      await prisma.perfilCobro.findUniqueOrThrow({ where: { tallerId: taller.tallerId } }),
    ).toMatchObject({ pagosimClienteId: 'cliente-2', marca: 'Mastercard', ultimosCuatro: '5555' });
  });

  it('si PagoSim no registra la tarjeta, avisa que no cobró y deja el motivo anotado', async () => {
    const aviso = vi.mocked(Logger.prototype.warn);
    aviso.mockClear();
    vi.mocked(pasarela.crearCliente).mockRejectedValueOnce(
      new ErrorPasarela('PagoSim rechazó el cliente', true),
    );

    const { body } = await pagar().expect(409);

    expect(body.message).toMatch(/No se hizo ningún cobro/);
    expect(pasarela.cobrar).not.toHaveBeenCalled();
    expect(await prisma.cobro.count()).toBe(0);
    expect(aviso).toHaveBeenCalledWith(
      expect.objectContaining({
        evento: 'cobro',
        paso: 'tarjeta-no-registrada',
        taller: SLUG,
        motivo: 'PagoSim rechazó el cliente',
      }),
    );
  });

  it('la configuración dice qué taller se cobra y con qué precio, y PagoSim recibe el mismo', async () => {
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);

    const { body } = await conTaller(app.getHttpServer(), SLUG)
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(200);
    await pagar().expect(200);

    expect(body).toMatchObject({
      taller: { slug: SLUG },
      personalizado: true,
      valorCop: VALOR,
    });
    const cobrado = vi.mocked(pasarela.cobrar).mock.calls[0]?.[0];
    expect(cobrado).toMatchObject({ tallerId: taller.tallerId, valorCop: VALOR });
    expect(cobrado?.descripcion).toContain(`taller ${SLUG}`);
  });

  it('si PagoSim no devuelve la marca ni los últimos dígitos, muestra los del formulario', async () => {
    vi.mocked(pasarela.crearCliente).mockResolvedValue({
      clienteId: 'cliente-1',
      marca: null,
      ultimosCuatro: null,
    });
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);
    await pagar().expect(200);

    const { body } = await conTaller(app.getHttpServer(), SLUG)
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(200);

    expect(body.tarjeta).toEqual({ marca: 'visa', ultimosCuatro: '9876', vence: '2031-05' });
  });

  it('la sesión de un taller no sirve para pagar el de otro', async () => {
    const otro = await crearTallerDePrueba(prisma, 'cobro-de-otro');

    await conTaller(app.getHttpServer(), 'cobro-de-otro')
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(401);
    await conTaller(app.getHttpServer(), 'cobro-de-otro')
      .post('/cobros/checkout')
      .set('Authorization', taller.admin.token)
      .send({ tokenTarjeta: 'token-1' })
      .expect(401);

    expect(pasarela.crearCliente).not.toHaveBeenCalled();
    expect(await prisma.cobro.count({ where: { tallerId: otro.tallerId } })).toBe(0);
  });

  it('la configuración muestra el pago sin confirmar hasta que se resuelve', async () => {
    const configuracion = async () =>
      (
        await conTaller(app.getHttpServer(), SLUG)
          .get('/cobros/configuracion')
          .set('Authorization', taller.admin.token)
          .expect(200)
      ).body.pagoEnCurso;
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);

    expect(await configuracion()).toBeNull();
    const { body } = await pagar().expect(200);
    expect(await configuracion()).toMatchObject({
      bill: body.bill,
      estado: 'PENDIENTE',
      valorCop: VALOR,
    });
    await confirmar(body.bill as string).expect(200);
    expect(await configuracion()).toBeNull();
  });

  it('un pago sin confirmar del mismo periodo se avisa y no vuelve a registrar la tarjeta', async () => {
    const cobertura = '2099-01-01T00:00:00.000Z';
    await prisma.taller.update({
      where: { id: taller.tallerId },
      data: { pruebaHasta: new Date(cobertura) },
    });
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);
    await pagar(cobertura).expect(200);
    await prisma.cobro.updateMany({ data: { creadoEn: new Date(Date.now() - 25 * 3_600_000) } });
    vi.mocked(pasarela.crearCliente).mockClear();

    const { body } = await conTaller(app.getHttpServer(), SLUG)
      .get('/cobros/configuracion')
      .set('Authorization', taller.admin.token)
      .expect(200);
    await pagar(cobertura).expect(409);

    expect(body.pagoEnCurso).toMatchObject({ estado: 'PENDIENTE' });
    expect(pasarela.crearCliente).not.toHaveBeenCalled();
  });

  it('dos envíos a la vez hacen un solo cobro', async () => {
    vi.mocked(pasarela.cobrar).mockImplementation(({ bill }: SolicitudCobro) =>
      Promise.resolve(aprobado(bill)),
    );

    const respuestas = await Promise.all([pagar(), pagar()]);

    expect(respuestas.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  it('si el webhook aprueba antes de que PagoSim responda, el pago se muestra aprobado', async () => {
    vi.mocked(pasarela.cobrar).mockImplementation(async ({ bill }: SolicitudCobro) => {
      await confirmar(bill).expect(200);
      return sinRespuesta;
    });

    const respuesta = await pagar().expect(200);

    expect(respuesta.body.estado).toBe('APROBADO');
    await expect(prisma.periodoPagado.count()).resolves.toBe(1);
  });

  it('una respuesta sin datos no borra la referencia que ya trajo el webhook', async () => {
    vi.mocked(pasarela.cobrar).mockImplementation(async ({ bill }: SolicitudCobro) => {
      await prisma.cobro.update({
        where: { bill },
        data: { refPagoSim: 'ref-1', transaccionId: 'tx-1' },
      });
      return sinRespuesta;
    });

    await pagar().expect(200);

    await expect(prisma.cobro.findFirstOrThrow()).resolves.toMatchObject({
      estado: 'PENDIENTE',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
    });
  });

  it('repetir el pago desde una página que no vio el anterior no cobra otro mes', async () => {
    vi.mocked(pasarela.cobrar).mockImplementation(({ bill }: SolicitudCobro) =>
      Promise.resolve(aprobado(bill)),
    );

    await pagar().expect(200);
    await pagar().expect(409);

    expect(pasarela.cobrar).toHaveBeenCalledTimes(1);
  });

  it('un pago pendiente que PagoSim ya rechazó no bloquea el siguiente', async () => {
    vi.mocked(pasarela.cobrar)
      .mockImplementationOnce(({ bill }: SolicitudCobro) =>
        Promise.resolve({ ...aprobado(bill), estado: 'PENDIENTE' }),
      )
      .mockImplementationOnce(({ bill }: SolicitudCobro) => Promise.resolve(aprobado(bill, 2)));
    const primero = await pagar().expect(200);
    vi.mocked(pasarela.consultar).mockResolvedValue({
      ...aprobado(primero.body.bill as string),
      estado: 'RECHAZADO',
    });

    const segundo = await pagar().expect(200);

    expect(segundo.body.estado).toBe('APROBADO');
    await expect(prisma.periodoPagado.count()).resolves.toBe(1);
  });

  it('registra cada paso del pago sin datos de la persona ni de la tarjeta', async () => {
    const log = vi.mocked(Logger.prototype.log);
    const warn = vi.mocked(Logger.prototype.warn);
    log.mockClear();
    warn.mockClear();
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);

    const { body } = await pagar().expect(200);
    await confirmar(body.bill as string).expect(200);
    await confirmar('<script>', 2).expect(404);

    const lineas = [...log.mock.calls, ...warn.mock.calls]
      .map(([linea]) => linea as { evento?: string; paso?: string; bill?: string })
      .filter(({ evento }) => evento === 'cobro');
    expect(lineas.map(({ paso }) => paso)).toEqual([
      'iniciado',
      'respuesta-pasarela',
      'confirmacion-recibida',
      'resuelto',
      'confirmacion-rechazada',
    ]);
    expect(lineas.at(-1)?.bill).toBe('desconocida');
    expect(JSON.stringify(lineas)).not.toMatch(
      /token-1|12345678|ana@example|Paz|4242|Calle|Medell|3001234567|10\.0\.0/,
    );
  });

  it('un pago que se confirma tarde suma su mes después del que ya está pagado', async () => {
    vi.mocked(pasarela.cobrar)
      .mockResolvedValueOnce(sinRespuesta)
      .mockImplementationOnce(({ bill }: SolicitudCobro) => Promise.resolve(aprobado(bill, 2)));
    const perdido = await pagar().expect(200);
    await prisma.cobro.updateMany({ data: { creadoEn: new Date(Date.now() - 25 * 3_600_000) } });
    await pagar().expect(200);

    await confirmar(perdido.body.bill as string).expect(200);

    const [primero, segundo] = await prisma.periodoPagado.findMany({ orderBy: { inicio: 'asc' } });
    expect(segundo?.inicio).toEqual(primero?.fin);
  });

  it('un pago aprobado no levanta la suspensión del taller', async () => {
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);
    const { body } = await pagar().expect(200);
    const where = { id: taller.tallerId };
    await prisma.taller.update({ where, data: { estado: 'SUSPENDIDO' } });

    await confirmar(body.bill as string).expect(200);

    await expect(prisma.taller.findUniqueOrThrow({ where })).resolves.toMatchObject({
      estado: 'SUSPENDIDO',
    });
  });

  it('guarda la dirección y el celular cifrados, y los exige para pagar', async () => {
    vi.mocked(pasarela.cobrar).mockResolvedValue(sinRespuesta);

    await pagar().expect(200);

    const perfil = await prisma.perfilCobro.findFirstOrThrow();
    expect(perfil.contactoCifrado).toBeTruthy();
    expect(JSON.stringify(perfil)).not.toMatch(/Calle|Medell|3001234567/);
    await conTaller(app.getHttpServer(), SLUG)
      .post('/cobros/checkout')
      .set('X-Forwarded-For', '10.0.1.1')
      .set('Authorization', taller.admin.token)
      .send({ tokenTarjeta: 'token-1', aceptaRenovacion: true })
      .expect(400);
  });

  it('quien ve la cobertura vigente sí puede pagar el mes siguiente', async () => {
    let n = 0;
    vi.mocked(pasarela.cobrar).mockImplementation(({ bill }: SolicitudCobro) =>
      Promise.resolve(aprobado(bill, ++n)),
    );

    const primero = await pagar().expect(200);
    await pagar(primero.body.periodoFin as string).expect(200);

    await expect(prisma.periodoPagado.count()).resolves.toBe(2);
  });
});
