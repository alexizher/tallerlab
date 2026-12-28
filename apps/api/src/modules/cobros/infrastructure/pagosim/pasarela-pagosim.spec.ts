import { PasarelaPagoSim } from './pasarela-pagosim.js';
import { validarFirmaPagoSim } from './firma.js';
import { PasarelaApagada } from '../pasarela-apagada.js';

const config = {
  url: 'http://127.0.0.1:4010/api/pagosim',
  llavePublica: 'publica',
  llavePrivada: 'privada',
  prueba: true,
  urlConfirmacion: 'https://tallerlab.example/api/plataforma/cobros/confirmacion',
};
const pagador = {
  nombre: 'Ana',
  apellido: 'Paz',
  email: 'ana@example.com',
  tipoDocumento: 'CC',
  documento: '123',
};
const solicitud = {
  ...pagador,
  tokenTarjeta: 'token',
  clienteId: 'cliente',
  valorCop: 119_000,
  bill: 'TLB-1',
  descripcion: 'Plan Taller',
  ip: '192.0.2.1',
  tallerId: 'taller',
  cobroId: 'cobro',
  urlRespuesta: 'https://taller.tallerlab.example/suscripcion',
};

const json = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status });
const peticiones = () => vi.fn<typeof fetch>().mockResolvedValueOnce(json({ bearer_token: 'jwt' }));

describe('pasarela PagoSim', () => {
  it('crea el cliente con token y devuelve solo marca y últimos cuatro', async () => {
    const fetch = peticiones().mockResolvedValueOnce(
      json({
        status: true,
        data: { customerId: 'c1', cards: [{ franchise: 'visa', mask: '457562******0326' }] },
      }),
    );
    const cliente = await new PasarelaPagoSim(config, fetch).crearCliente({
      tokenTarjeta: 'token',
      nombre: 'Ana',
      email: 'ana@example.com',
    });
    expect(cliente).toEqual({ clienteId: 'c1', marca: 'visa', ultimosCuatro: '0326' });
    expect(fetch.mock.calls[1]?.[0]).toBe(
      'http://127.0.0.1:4010/api/pagosim/payment/v1/customer/create',
    );
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))).toMatchObject({
      token_card: 'token',
      default: true,
      test: 'TRUE',
    });
  });

  it('al agregar una tarjeta la deja predeterminada y reutiliza el JWT', async () => {
    const fetch = peticiones()
      .mockResolvedValueOnce(
        json({ success: true, data: [{ franchise: 'visa', mask: '457562******0326' }] }),
      )
      .mockResolvedValueOnce(json({ success: true }));
    await expect(new PasarelaPagoSim(config, fetch).agregarTarjeta('c1', 'token')).resolves.toEqual(
      {
        marca: 'visa',
        ultimosCuatro: '0326',
      },
    );
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[1]?.[0]).toContain('/v1/customer/add/token');
    expect(fetch.mock.calls[2]?.[0]).toContain('/payment/v1/customer/reasign/card/default');
    expect(fetch.mock.calls[2]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer jwt' });
  });

  it('cobra el valor exacto en COP, con facturación y referencia propias', async () => {
    const fetch = peticiones().mockResolvedValueOnce(
      json({ success: true, data: { ref_pagosim: 99, cod_respuesta: 1, transactionID: 't1' } }),
    );
    await expect(new PasarelaPagoSim(config, fetch).cobrar(solicitud)).resolves.toMatchObject({
      estado: 'APROBADO',
      refPagoSim: '99',
      transaccionId: 't1',
    });
    expect(fetch.mock.calls[1]?.[0]).toContain('/payment/v1/charge/create');
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))).toMatchObject({
      value: '119000',
      currency: 'COP',
      dues: '1',
      bill: 'TLB-1',
      url_confirmation: config.urlConfirmacion,
      url_response: solicitud.urlRespuesta,
      extras: { extra1: 'taller', extra2: 'cobro' },
      use_default_card_customer: true,
      test: 'TRUE',
    });
  });

  it.each([408, 429, 500, 503])('deja el HTTP %s como desconocido', async (status) => {
    const fetch = peticiones().mockResolvedValueOnce(json({ success: false }, status));
    await expect(new PasarelaPagoSim(config, fetch).cobrar(solicitud)).resolves.toMatchObject({
      estado: 'DESCONOCIDO',
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('deja la respuesta perdida o ilegible como desconocida', async () => {
    for (const fetch of [
      peticiones().mockRejectedValueOnce(new Error('red interrumpida')),
      peticiones().mockResolvedValueOnce(new Response('error de proxy')),
      peticiones().mockResolvedValueOnce(json({ success: true, data: { cod_respuesta: 1 } })),
    ]) {
      await expect(new PasarelaPagoSim(config, fetch).cobrar(solicitud)).resolves.toMatchObject({
        estado: 'DESCONOCIDO',
      });
    }
  });

  it('conserva la razón de un rechazo HTTP explícito', async () => {
    const fetch = peticiones().mockResolvedValueOnce(
      json({ success: false, data: { response_reason_text: 'Tarjeta bloqueada' } }, 400),
    );
    await expect(new PasarelaPagoSim(config, fetch).cobrar(solicitud)).resolves.toMatchObject({
      estado: 'FALLIDO',
      razon: 'Tarjeta bloqueada',
    });
  });

  it('distingue rechazo, pendiente y fallo definitivo de la pasarela', async () => {
    const fetch = peticiones()
      .mockResolvedValueOnce(json({ data: { cod_respuesta: 2, ref_pagosim: 'r' } }))
      .mockResolvedValueOnce(json({ data: { cod_respuesta: 7, ref_pagosim: 's' } }))
      .mockResolvedValueOnce(json({ success: false }, 400));
    const pasarela = new PasarelaPagoSim(config, fetch);
    for (const estado of ['RECHAZADO', 'PENDIENTE', 'FALLIDO']) {
      await expect(pasarela.cobrar(solicitud)).resolves.toMatchObject({ estado });
    }
  });

  it('consulta la referencia y devuelve factura, moneda, monto y modo consultados', async () => {
    const fetch = peticiones().mockResolvedValueOnce(
      json({
        data: {
          data: {
            x_ref_pagosim: '99',
            x_transaction_id: 't1',
            x_cod_transaction_state: '1',
            x_id_invoice: 'TLB-1',
            x_amount: '119000.00',
            x_currency_code: 'COP',
            x_test_request: 'TRUE',
          },
        },
      }),
    );
    await expect(new PasarelaPagoSim(config, fetch).consultar('99')).resolves.toMatchObject({
      estado: 'APROBADO',
      refPagoSim: '99',
      bill: 'TLB-1',
      monto: '119000.00',
      moneda: 'COP',
      prueba: true,
    });
    expect(fetch.mock.calls[1]?.[0]).toBe(
      'http://127.0.0.1:4010/api/pagosim/restpagos/transaction/response.json?ref_pagosim=99&public_key=publica',
    );
  });

  it.each([
    ['Aceptada', 'APROBADO'],
    ['Rechazada', 'RECHAZADO'],
    ['Pendiente', 'PENDIENTE'],
    ['Fallida', 'FALLIDO'],
  ] as const)('reconoce el estado actual: %s', async (respuesta, estado) => {
    const fetch = peticiones().mockResolvedValueOnce(
      json({
        data: {
          x_ref_pagosim: '99',
          x_transaction_id: 't1',
          x_response: respuesta,
          x_id_invoice: 'TLB-1',
          x_amount: '119000.00',
          x_currency_code: 'COP',
          x_test_request: 'TRUE',
        },
      }),
    );
    await expect(new PasarelaPagoSim(config, fetch).consultar('99')).resolves.toMatchObject({
      estado,
      bill: 'TLB-1',
    });
  });
});

describe('pasarela apagada', () => {
  it('simula cobros consultables fuera de producción', async () => {
    const pasarela = new PasarelaApagada(false);
    const resultado = await pasarela.cobrar(solicitud);
    expect(resultado).toMatchObject({ estado: 'APROBADO', prueba: true });
    await expect(pasarela.consultar(resultado.refPagoSim!)).resolves.toEqual(resultado);
  });

  it('en producción rechaza la simulación', async () => {
    const pasarela = new PasarelaApagada(true);
    await expect(pasarela.cobrar(solicitud)).rejects.toThrow('deshabilitada');
  });
});

it('verifica SHA-256 de PagoSim, incluido monto, moneda y mayúsculas', () => {
  const campos = {
    x_ref_pagosim: '123',
    x_transaction_id: 'abc',
    x_amount: '65000.00',
    x_currency_code: 'COP',
  };
  const firma = '219782fc98630a3550e978559117c1b84176db22138828bf64f7f1c68bf1075d';
  expect(validarFirmaPagoSim('cust', 'pkey', campos, firma)).toBe(true);
  expect(validarFirmaPagoSim('cust', 'pkey', campos, firma.toUpperCase())).toBe(true);
  expect(validarFirmaPagoSim('cust', 'pkey', { ...campos, x_amount: '65001.00' }, firma)).toBe(
    false,
  );
  expect(validarFirmaPagoSim('cust', 'pkey', campos, '00')).toBe(false);
});
