import { ConflictException } from '@nestjs/common';
import type { PlanTaller } from '@tallerlab/contracts';
import { PLANES_INICIALES } from '../../../../test/apoyo/planes.js';
import type { Cifrador } from '../../../shared/domain/cifrador.js';
import type { Reloj } from '../../../shared/domain/reloj.js';
import type { Env } from '../../../shared/infrastructure/config/env.js';
import { ErrorPasarela, type PasarelaPago } from '../domain/pasarela-pago.js';
import type { EntradaCheckout } from '../domain/checkout.js';
import { CheckoutSuscripcion } from './checkout-suscripcion.js';

const AHORA = new Date('2026-12-13T12:00:00Z');
const catalogoPlan = {
  findUniqueOrThrow: ({ where: { plan } }: { where: { plan: PlanTaller } }) =>
    Promise.resolve({ plan, ...PLANES_INICIALES[plan] }),
};
const entrada: EntradaCheckout = {
  tallerId: 'taller-1',
  tokenTarjeta: 'token-seguro',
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
  urlRespuesta: 'http://localhost:3001/suscripcion',
  coberturaHasta: null,
};

function armar(
  estadoPasarela: 'APROBADO' | 'RECHAZADO' | 'DESCONOCIDO' = 'APROBADO',
  modoPrueba = true,
) {
  const periodoCreate = vi.fn();
  const tallerUpdate = vi.fn();
  const cobroCreate = vi.fn();
  const cobroUpdate = vi.fn();
  const perfilUpsert = vi.fn();
  let estadoCobro = 'PENDIENTE';
  let refPagoSim: string | null = null;
  let transaccionId: string | null = null;
  const cobroFindFirst = vi.fn(async () => ({
    id: 'cobro-1',
    tallerId: 'taller-1',
    bill: 'TLB-taller-1-prueba',
    estado: estadoCobro,
    plan: 'TALLER',
    valorCop: 119_000,
    periodoInicio: new Date('2026-12-13T12:00:00Z'),
    periodoFin: new Date('2027-01-13T12:00:00Z'),
    refPagoSim,
    transaccionId,
  }));
  const cobroUpdateMany = vi.fn(
    async ({ where, data }: { where: { estado: string }; data: Record<string, unknown> }) => {
      if (estadoCobro !== where.estado) return { count: 0 };
      estadoCobro = String(data.estado);
      refPagoSim = typeof data.refPagoSim === 'string' ? data.refPagoSim : null;
      transaccionId = typeof data.transaccionId === 'string' ? data.transaccionId : null;
      return { count: 1 };
    },
  );
  const tx = {
    $queryRaw: vi.fn(),
    catalogoPlan,
    cobro: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUniqueOrThrow: vi.fn().mockImplementation(() =>
        Promise.resolve({
          estado: estadoCobro,
          refPagoSim,
          transaccionId,
          plan: 'TALLER',
          periodoInicio: new Date('2026-12-13T12:00:00Z'),
          periodoFin: new Date('2027-01-13T12:00:00Z'),
          condiciones: null,
        }),
      ),
      count: vi.fn().mockResolvedValue(0),
      create: cobroCreate,
      update: cobroUpdate,
      updateMany: cobroUpdateMany,
    },
    perfilCobro: { upsert: perfilUpsert },
    periodoPagado: { create: periodoCreate, findFirst: vi.fn().mockResolvedValue(null) },
    taller: {
      updateMany: tallerUpdate,
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        plan: 'TALLER',
        pruebaHasta: null,
        exentoCobro: false,
      }),
    },
  };
  const prisma = {
    cobro: {
      // Sin factura es la búsqueda de un pago anterior por conciliar: aquí no hay.
      findFirst: vi.fn(({ where }: { where: { bill?: string } }) =>
        where.bill ? cobroFindFirst() : Promise.resolve(null),
      ),
    },
    taller: {
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 'taller-1',
        slug: 'ana',
        plan: 'TALLER',
        pruebaHasta: null,
        exentoCobro: false,
      }),
    },
    perfilCobro: { findUnique: vi.fn().mockResolvedValue(null) },
    periodoPagado: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(async (ejecutar: (transaccion: typeof tx) => Promise<unknown>) =>
      ejecutar(tx),
    ),
  };
  const pasarela: PasarelaPago = {
    preparar: vi.fn(),
    crearCliente: vi
      .fn()
      .mockResolvedValue({ clienteId: 'pagosim-1', marca: 'visa', ultimosCuatro: '0326' }),
    consultar: vi.fn(),
    cobrar: vi.fn(async (cobro) => ({
      estado: estadoPasarela,
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill: cobro.bill,
      monto: String(cobro.valorCop),
      moneda: 'COP',
      prueba: true,
    })),
  };
  const cifrador: Cifrador = {
    cifrar: (valor) => `cifrado:${valor}`,
    descifrar: (valor) => valor,
    huellaTelefono: (valor) => valor,
  };
  const reloj: Reloj = { ahora: () => AHORA };
  const env = { NODE_ENV: 'test', PAYMENTS_PROVIDER: 'pagosim', PAGOSIM_TEST: modoPrueba } as Env;
  return {
    caso: new CheckoutSuscripcion(prisma as never, cifrador, pasarela, reloj, env),
    prisma,
    pasarela,
    periodoCreate,
    tallerUpdate,
    cobroCreate,
    cobroUpdate,
    perfilUpsert,
    tx,
  };
}

describe('CheckoutSuscripcion', () => {
  it('avisa que no hay conexión con PagoSim antes de que se envíe la tarjeta', async () => {
    const { caso, pasarela } = armar();
    await expect(caso.preparar('taller-1')).resolves.toBeUndefined();
    vi.mocked(pasarela.preparar).mockRejectedValue(
      new ErrorPasarela('PagoSim no respondió (EAI_AGAIN)', false),
    );
    await expect(caso.preparar('taller-1')).rejects.toMatchObject({ status: 503 });
  });

  it('crea el perfil y cobra el precio del plan, activa el taller y aplica un periodo', async () => {
    const contexto = armar();
    const resultado = await contexto.caso.ejecutar(entrada);

    expect(resultado).toMatchObject({ estado: 'APROBADO', plan: 'TALLER', valorCop: 119_000 });
    expect(contexto.pasarela.crearCliente).toHaveBeenCalledWith({
      tokenTarjeta: 'token-seguro',
      nombre: 'Ana',
      apellido: 'Paz',
      email: 'ana@example.com',
      contacto: entrada.contacto,
    });
    expect(contexto.pasarela.cobrar).toHaveBeenCalledWith(
      expect.objectContaining({
        valorCop: 119_000,
        documento: '12345678',
        contacto: {
          direccion: 'Calle 10 # 5-20',
          departamento: 'Antioquia',
          ciudad: 'Medellín',
          celular: '3001234567',
          telefono: null,
        },
        clienteId: 'pagosim-1',
      }),
    );
    expect(contexto.perfilUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          tokenCifrado: 'cifrado:token-seguro',
          documentoCifrado: 'cifrado:12345678',
        }),
      }),
    );
    expect(contexto.periodoCreate).toHaveBeenCalledOnce();
    expect(contexto.tallerUpdate).toHaveBeenCalledWith({
      where: { id: 'taller-1', estado: { not: 'SUSPENDIDO' } },
      data: { estado: 'ACTIVO' },
    });
  });

  it('no activa ni aplica cobertura si la pasarela rechaza', async () => {
    const contexto = armar('RECHAZADO');

    await expect(contexto.caso.ejecutar(entrada)).rejects.toBeInstanceOf(ConflictException);

    expect(contexto.periodoCreate).not.toHaveBeenCalled();
    expect(contexto.tallerUpdate).not.toHaveBeenCalled();
    expect(contexto.tx.cobro.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: expect.any(String), estado: 'PENDIENTE' },
        data: expect.objectContaining({ estado: 'RECHAZADO' }),
      }),
    );
  });

  it('un pago de prueba aprobado en producción queda fallido: no activa ni bloquea otro pago', async () => {
    const contexto = armar('APROBADO', false);
    await expect(contexto.caso.ejecutar(entrada)).rejects.toThrow(/modo pruebas/);

    expect(contexto.tx.cobro.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estado: 'FALLIDO', aplicadoEn: null }),
      }),
    );
    expect(contexto.periodoCreate).not.toHaveBeenCalled();
  });

  it('devuelve la factura cuando el cobro queda pendiente de confirmación', async () => {
    const contexto = armar('DESCONOCIDO');

    const resultado = await contexto.caso.ejecutar(entrada);

    expect(resultado).toMatchObject({ estado: 'PENDIENTE', bill: expect.stringMatching(/^TLB-/) });
    expect(contexto.periodoCreate).not.toHaveBeenCalled();
    expect(contexto.tallerUpdate).not.toHaveBeenCalled();
    expect(contexto.tx.cobro.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estado: 'PENDIENTE' }),
      }),
    );
  });

  it('reconcilia con PagoSim y activa el taller al consultar un cobro aprobado', async () => {
    const contexto = armar('DESCONOCIDO');
    contexto.pasarela.cobrar = vi.fn().mockResolvedValue({
      estado: 'PENDIENTE',
      refPagoSim: 'ref-1',
      transaccionId: null,
      bill: 'TLB-taller-1-prueba',
      monto: '119000',
      moneda: 'COP',
      prueba: true,
    });
    await contexto.caso.ejecutar(entrada);
    contexto.pasarela.consultar = vi.fn().mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill: 'TLB-taller-1-prueba',
      monto: '119000',
      moneda: 'COP',
      prueba: true,
    });

    const resultado = await contexto.caso.estado('taller-1', 'TLB-taller-1-prueba');

    expect(contexto.pasarela.consultar).toHaveBeenCalledWith('ref-1');
    expect(resultado.estado).toBe('APROBADO');
    expect(contexto.periodoCreate).toHaveBeenCalledOnce();
    expect(contexto.tallerUpdate).toHaveBeenCalledWith({
      where: { id: 'taller-1', estado: { not: 'SUSPENDIDO' } },
      data: { estado: 'ACTIVO' },
    });
  });

  it('no activa la cuenta si la respuesta de PagoSim no corresponde a la factura', async () => {
    const contexto = armar('DESCONOCIDO');
    contexto.pasarela.cobrar = vi.fn().mockResolvedValue({
      estado: 'PENDIENTE',
      refPagoSim: 'ref-1',
      transaccionId: null,
      bill: 'TLB-taller-1-prueba',
      monto: '119000',
      moneda: 'COP',
      prueba: true,
    });
    await contexto.caso.ejecutar(entrada);
    contexto.pasarela.consultar = vi.fn().mockResolvedValue({
      estado: 'APROBADO',
      refPagoSim: 'ref-1',
      transaccionId: 'tx-1',
      bill: 'TLB-otra-factura',
      monto: '119000',
      moneda: 'COP',
      prueba: true,
    });

    const resultado = await contexto.caso.estado('taller-1', 'TLB-taller-1-prueba');

    expect(resultado.estado).toBe('PENDIENTE');
    expect(contexto.periodoCreate).not.toHaveBeenCalled();
    expect(contexto.tallerUpdate).not.toHaveBeenCalled();
  });

  it('no duplica un cobro pendiente del mismo periodo', async () => {
    const contexto = armar();
    contexto.tx.cobro.findFirst.mockResolvedValue({ id: 'cobro-existente' });

    await expect(contexto.caso.ejecutar(entrada)).rejects.toBeInstanceOf(ConflictException);

    expect(contexto.cobroCreate).not.toHaveBeenCalled();
    expect(contexto.pasarela.cobrar).not.toHaveBeenCalled();
  });
});
