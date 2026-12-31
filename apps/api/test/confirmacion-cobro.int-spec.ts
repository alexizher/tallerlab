import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import {
  SERVICIO_CHECKOUT_SUSCRIPCION,
  type ServicioCheckoutSuscripcion,
} from '../src/modules/cobros/domain/checkout.js';
import { PASARELA_PAGO, type PasarelaPago } from '../src/modules/cobros/domain/pasarela-pago.js';
import { ProgramadorCobros } from '../src/modules/cobros/infrastructure/programador-cobros.js';
import { ENV, type Env, loadEnv } from '../src/shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../src/shared/infrastructure/prisma/prisma-plataforma.service.js';
import { crearTallerDePrueba } from './apoyo/taller-de-prueba.js';

const SLUG = 'confirmacion-cobro';
const CUST_ID = 'cust-pruebas';
const P_KEY = 'pkey-pruebas';

function firma(refPagoSim: string, transaccionId: string, monto: string, moneda: string) {
  return createHash('sha256')
    .update([CUST_ID, P_KEY, refPagoSim, transaccionId, monto, moneda].join('^'))
    .digest('hex');
}

describe('Confirmación PagoSim de cobros (integración)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaPlataforma;
  let pasarela: PasarelaPago;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    pasarela = {
      preparar: vi.fn(),
      crearCliente: vi.fn(),
      cobrar: vi.fn(),
      consultar: vi.fn(),
    };
    const env = {
      ...loadEnv(process.env),
      PAYMENTS_PROVIDER: 'pagosim',
      // Con `get` una prueba puede cambiar el modo.
      get PAGOSIM_TEST() {
        return true;
      },
      PAGOSIM_P_CUST_ID_CLIENTE: CUST_ID,
      PAGOSIM_P_KEY: P_KEY,
      PAGOSIM_PUBLIC_KEY: 'publica-pruebas',
      PAGOSIM_PRIVATE_KEY: 'privada-pruebas',
      PAYMENTS_PUBLIC_BASE_URL: 'https://checkout.example.test',
    };
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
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
    vi.mocked(pasarela.consultar).mockReset();
  });

  async function cobroPendiente() {
    const taller = await crearTallerDePrueba(prisma, SLUG);
    await prisma.taller.update({ where: { id: taller.tallerId }, data: { exentoCobro: false } });
    const bill = 'TLB-confirmacion-1';
    const inicio = new Date('2026-12-13T12:00:00Z');
    const fin = new Date('2027-01-13T12:00:00Z');
    const cobro = await prisma.cobro.create({
      data: {
        tallerId: taller.tallerId,
        periodoInicio: inicio,
        periodoFin: fin,
        plan: 'PRO',
        valorCop: 199_000,
        intento: 1,
        bill,
      },
    });
    return { taller, cobro, bill, inicio, fin };
  }

  it('valida firma, consulta el estado canónico y aplica la cobertura una sola vez', async () => {
    const { taller, cobro, bill, inicio, fin } = await cobroPendiente();
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill,
      monto: '199000.00',
      moneda: 'COP',
      prueba: true,
    });
    const payload = {
      x_ref_pagosim: 'ref-1',
      x_transaction_id: 'tx-1',
      x_amount: '199000.00',
      x_currency_code: 'COP',
      x_signature: firma('ref-1', 'tx-1', '199000.00', 'COP'),
      x_id_invoice: bill,
      x_test_request: 'true',
    };

    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send(payload)
      .expect(200);
    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send(payload)
      .expect(200);

    await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
    });
    await expect(
      prisma.periodoPagado.findMany({ where: { tallerId: taller.tallerId } }),
    ).resolves.toMatchObject([{ cobroId: cobro.id, inicio, fin, plan: 'PRO' }]);
    await expect(
      prisma.taller.findUnique({ where: { id: taller.tallerId } }),
    ).resolves.toMatchObject({
      estado: 'ACTIVO',
    });
    expect(pasarela.consultar).toHaveBeenCalledTimes(2);
  });

  it('asocia la factura al taller correcto aunque existan cobros de otros talleres', async () => {
    const { taller: pagador, bill } = await cobroPendiente();
    const otroTaller = await crearTallerDePrueba(prisma, 'confirmacion-otro-taller');
    await prisma.taller.update({
      where: { id: otroTaller.tallerId },
      data: { exentoCobro: false },
    });
    await prisma.cobro.create({
      data: {
        tallerId: otroTaller.tallerId,
        periodoInicio: new Date('2026-12-13T12:00:00Z'),
        periodoFin: new Date('2027-01-13T12:00:00Z'),
        plan: 'PRO',
        valorCop: 199_000,
        intento: 1,
        bill: 'TLB-otro-taller-1',
      },
    });
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-pagador',
      transaccionId: 'tx-pagador',
      bill,
      monto: '199000.00',
      moneda: 'COP',
      prueba: true,
    });

    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send({
        x_ref_pagosim: 'ref-pagador',
        x_transaction_id: 'tx-pagador',
        x_amount: '199000.00',
        x_currency_code: 'COP',
        x_signature: firma('ref-pagador', 'tx-pagador', '199000.00', 'COP'),
        x_id_invoice: bill,
        x_test_request: 'true',
      })
      .expect(200);

    await expect(
      prisma.periodoPagado.findMany({ select: { tallerId: true, cobroId: true } }),
    ).resolves.toMatchObject([{ tallerId: pagador.tallerId }]);
    await expect(
      prisma.periodoPagado.count({ where: { tallerId: otroTaller.tallerId } }),
    ).resolves.toBe(0);
  });

  describe('un pago retenido se resuelve con otro número de transacción', () => {
    const retenido = async () => {
      const datos = await cobroPendiente();
      await prisma.cobro.update({
        where: { id: datos.cobro.id },
        data: { refPagoSim: 'ref-1', transaccionId: 'tx-retenida' },
      });
      return datos;
    };
    const resuelto = (bill: string, estado: 'APROBADO' | 'RECHAZADO', refPagoSim = 'ref-1') => {
      vi.mocked(pasarela.consultar).mockResolvedValue({
        estado,
        refPagoSim,
        transaccionId: '000000',
        bill,
        monto: '199000.00',
        moneda: 'COP',
        prueba: true,
      });
      return {
        x_ref_pagosim: refPagoSim,
        x_transaction_id: '000000',
        x_amount: '199000.00',
        x_currency_code: 'COP',
        x_signature: firma(refPagoSim, '000000', '199000.00', 'COP'),
        x_id_invoice: bill,
        x_test_request: 'true',
      };
    };
    const enviar = (payload: object) =>
      request(app.getHttpServer()).post('/plataforma/cobros/confirmacion').send(payload);

    it.each([
      ['RECHAZADO', 0],
      ['APROBADO', 1],
    ] as const)('%s por el webhook, aunque llegue repetido', async (estado, periodos) => {
      const { cobro, bill } = await retenido();
      const payload = resuelto(bill, estado);

      await enviar(payload).expect(200);
      await enviar(payload).expect(200);

      await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
        estado,
        refPagoSim: 'ref-1',
        transaccionId: '000000',
      });
      await expect(prisma.periodoPagado.count()).resolves.toBe(periodos);
    });

    it('otra referencia de PagoSim no resuelve la factura', async () => {
      const { cobro, bill } = await retenido();

      await enviar(resuelto(bill, 'APROBADO', 'ref-2')).expect(409);

      await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
        estado: 'PENDIENTE',
        refPagoSim: 'ref-1',
      });
      expect(pasarela.consultar).not.toHaveBeenCalled();
    });

    it.each([
      ['RECHAZADO', 0],
      ['APROBADO', 1],
    ] as const)('%s en la revisión periódica, sin webhook', async (estado, periodos) => {
      const { taller, cobro, bill } = await retenido();
      resuelto(bill, estado);

      // Antes de las 7 a. m. de Colombia no corre la renovación diaria.
      await app.get(ProgramadorCobros).correrSiToca(new Date('2026-12-14T08:00:00Z'));

      await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
        estado,
        tallerId: taller.tallerId,
      });
      await expect(prisma.periodoPagado.count()).resolves.toBe(periodos);
    });

    it('la revisión periódica sigue con los demás pagos si uno falla', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const { cobro, bill } = await retenido();
      const otro = await crearTallerDePrueba(prisma, 'confirmacion-otro-taller');
      const cobroOtro = await prisma.cobro.create({
        data: {
          tallerId: otro.tallerId,
          periodoInicio: new Date('2026-12-13T12:00:00Z'),
          periodoFin: new Date('2027-01-13T12:00:00Z'),
          plan: 'PRO',
          valorCop: 199_000,
          intento: 1,
          bill: 'TLB-falla-1',
          refPagoSim: 'ref-falla',
          creadoEn: new Date('2026-12-01T12:00:00Z'),
        },
      });
      resuelto(bill, 'RECHAZADO');
      const respuesta = await pasarela.consultar('ref-1');
      vi.mocked(pasarela.consultar).mockImplementation((ref) =>
        ref === 'ref-falla' ? Promise.reject(new Error('sin red')) : Promise.resolve(respuesta),
      );

      await app.get(ProgramadorCobros).correrSiToca(new Date('2026-12-14T08:00:00Z'));

      await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
        estado: 'RECHAZADO',
      });
      await expect(prisma.cobro.findUnique({ where: { id: cobroOtro.id } })).resolves.toMatchObject(
        { estado: 'PENDIENTE' },
      );
      expect(error).toHaveBeenCalledWith(expect.stringContaining('TLB-falla-1'));
      error.mockRestore();
    });
  });

  it.each([
    ['de prueba con TallerLab cobrando de verdad', true, false, 'FALLIDO'],
    ['real con TallerLab en pruebas', false, true, 'PENDIENTE'],
  ])('un pago %s no activa la cuenta', async (_caso, prueba, modoPrueba, estado) => {
    const { cobro, bill } = await cobroPendiente();
    await prisma.cobro.update({ where: { id: cobro.id }, data: { refPagoSim: 'ref-1' } });
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill,
      monto: '199000',
      moneda: 'COP',
      prueba,
    });
    const env = app.get<Env>(ENV);
    const modo = vi.spyOn(env, 'PAGOSIM_TEST', 'get').mockReturnValue(modoPrueba);
    try {
      await app
        .get<ServicioCheckoutSuscripcion>(SERVICIO_CHECKOUT_SUSCRIPCION)
        .conciliarPendientes();
    } finally {
      modo.mockRestore();
    }
    await expect(
      prisma.cobro.findUniqueOrThrow({ where: { id: cobro.id } }),
    ).resolves.toMatchObject({ estado, aplicadoEn: null });
    await expect(prisma.periodoPagado.count()).resolves.toBe(0);
  });

  it('rechaza una firma incorrecta sin consultar ni cambiar el cobro', async () => {
    const { cobro, bill } = await cobroPendiente();

    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send({
        x_ref_pagosim: 'ref-1',
        x_transaction_id: 'tx-1',
        x_amount: '199000.00',
        x_currency_code: 'COP',
        x_signature: '0'.repeat(64),
        x_id_invoice: bill,
        x_test_request: 'true',
      })
      .expect(400);

    await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
      estado: 'PENDIENTE',
      refPagoSim: null,
    });
    expect(pasarela.consultar).not.toHaveBeenCalled();
  });

  it('no aplica un pago si PagoSim consulta otra factura o un monto distinto', async () => {
    const { taller, cobro, bill } = await cobroPendiente();
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill: 'otra-factura',
      monto: '1.00',
      moneda: 'COP',
      prueba: true,
    });

    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send({
        x_ref_pagosim: 'ref-1',
        x_transaction_id: 'tx-1',
        x_amount: '199000.00',
        x_currency_code: 'COP',
        x_signature: firma('ref-1', 'tx-1', '199000.00', 'COP'),
        x_id_invoice: bill,
        x_test_request: 'true',
      })
      .expect(400);

    await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
      estado: 'PENDIENTE',
    });
    await expect(
      prisma.periodoPagado.count({ where: { tallerId: taller.tallerId } }),
    ).resolves.toBe(0);
  });

  it('no convierte una notificación tardía en una aprobación de otro intento', async () => {
    const { cobro, bill } = await cobroPendiente();
    await prisma.cobro.update({ where: { id: cobro.id }, data: { estado: 'RECHAZADO' } });
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill,
      monto: '199000.00',
      moneda: 'COP',
      prueba: true,
    });

    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send({
        x_ref_pagosim: 'ref-1',
        x_transaction_id: 'tx-1',
        x_amount: '199000.00',
        x_currency_code: 'COP',
        x_signature: firma('ref-1', 'tx-1', '199000.00', 'COP'),
        x_id_invoice: bill,
        x_test_request: 'true',
      })
      .expect(409);

    await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
      estado: 'RECHAZADO',
    });
  });

  it('acepta webhook GET según contrato y en el modo de prueba configurado', async () => {
    const { cobro, bill } = await cobroPendiente();
    vi.mocked(pasarela.consultar).mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-get',
      transaccionId: 'tx-get',
      bill,
      monto: '199000.00',
      moneda: 'COP',
      prueba: true,
    });
    const params = {
      x_ref_pagosim: 'ref-get',
      x_transaction_id: 'tx-get',
      x_amount: '199000.00',
      x_currency_code: 'COP',
      x_signature: firma('ref-get', 'tx-get', '199000.00', 'COP'),
      x_id_invoice: bill,
      x_test_request: 'TRUE',
    };

    await request(app.getHttpServer())
      .get('/plataforma/cobros/confirmacion')
      .query(params)
      .expect(200);
    await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
      estado: 'APROBADO',
    });
  });

  it('rechaza webhook con modo de prueba distinto sin consultar PagoSim', async () => {
    const { cobro, bill } = await cobroPendiente();

    await request(app.getHttpServer())
      .post('/plataforma/cobros/confirmacion')
      .send({
        x_ref_pagosim: 'ref-1',
        x_transaction_id: 'tx-1',
        x_amount: '199000.00',
        x_currency_code: 'COP',
        x_signature: firma('ref-1', 'tx-1', '199000.00', 'COP'),
        x_id_invoice: bill,
        x_test_request: 'false',
      })
      .expect(400);

    await expect(prisma.cobro.findUnique({ where: { id: cobro.id } })).resolves.toMatchObject({
      estado: 'PENDIENTE',
    });
    expect(pasarela.consultar).not.toHaveBeenCalled();
  });
});
