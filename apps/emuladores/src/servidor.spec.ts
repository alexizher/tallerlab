import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { leerConfiguracion } from './configuracion.ts';
import { Emuladores } from './servidor.ts';

const abrir = async (servidor: Server) => {
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
  return `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
};

describe('servicios emulados', () => {
  let emulador: Server;
  let api: Server;
  let base: string;
  let urlApi: string;
  let recibidos: { url: string; cabeceras: NodeJS.Dict<string | string[]>; cuerpo: unknown }[];
  let respuestaApi: unknown;

  const pedir = async (metodo: string, ruta: string, cuerpo?: unknown) => {
    const r = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: { 'content-type': 'application/json' },
      ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
    });
    const texto = await r.text();
    return { estado: r.status, cuerpo: texto ? JSON.parse(texto) : null };
  };

  beforeEach(async () => {
    recibidos = [];
    respuestaApi = {};
    api = createServer((req, res) => {
      let texto = '';
      req.on('data', (parte) => (texto += String(parte)));
      req.on('end', () => {
        recibidos.push({
          url: req.url ?? '',
          cabeceras: req.headers,
          cuerpo: JSON.parse(texto),
        });
        res.end(JSON.stringify(respuestaApi));
      });
    });
    urlApi = await abrir(api);
    emulador = new Emuladores(leerConfiguracion({ API_URL: urlApi })).crearServidor();
    base = await abrir(emulador);
  });

  afterEach(() => {
    emulador.close();
    api.close();
  });

  it('guarda el correo y lo devuelve filtrado por destinatario', async () => {
    for (const to of ['ana@correo.example', 'beto@correo.example'])
      await pedir('POST', '/api/correo/emails', { to, subject: 'Hola', text: 'Código 123456' });

    const { cuerpo } = await pedir('GET', '/_mensajes?canal=correo&para=ANA@correo.example');
    expect(cuerpo).toHaveLength(1);
    expect(cuerpo[0]).toMatchObject({ para: 'ana@correo.example', texto: 'Código 123456' });
  });

  it('falla las veces pedidas y después vuelve a responder', async () => {
    await pedir('POST', '/_fallos', { servicio: 'correo', estado: 500, veces: 2 });
    const estados = [];
    for (let i = 0; i < 3; i++)
      estados.push((await pedir('POST', '/api/correo/emails', { to: 'a@b.example' })).estado);
    expect(estados).toEqual([500, 500, 200]);
  });

  it.each([
    { servicio: 'inventado', estado: 500 },
    { servicio: 'correo', estado: 200 },
    { servicio: 'correo', estado: 500, veces: 0 },
  ])('rechaza un fallo mal pedido: %o', async (fallo) => {
    expect((await pedir('POST', '/_fallos', fallo)).estado).toBe(400);
  });

  it('el desenlace del cobro sale de la tarjeta guardada', async () => {
    const cliente = await pedir('POST', '/api/pagosim/payment/v1/customer/create', {
      token_card: 'tok_prueba_rechazada_0002_x',
    });
    expect(cliente.cuerpo.data.cards).toEqual([{ franchise: 'visa', mask: '************0002' }]);

    const cobro = await pedir('POST', '/api/pagosim/payment/v1/charge/create', {
      customer_id: cliente.cuerpo.data.customerId,
      bill: 'F-1',
      value: '69000',
      currency: 'COP',
      test: 'TRUE',
    });
    expect(cobro.cuerpo.data).toMatchObject({ x_id_invoice: 'F-1', x_response: 'Rechazada' });
  });

  it('resolver un pago pendiente confirma a la API con firma', async () => {
    const { cuerpo } = await pedir('POST', '/api/pagosim/payment/v1/charge/create', {
      token_card: 'tok_prueba_pendiente_0259_x',
      bill: 'F-2',
      value: '69000',
      currency: 'COP',
      test: 'TRUE',
      url_confirmation: `${urlApi}/confirmacion`,
    });
    const ref = cuerpo.data.x_ref_pagosim as string;
    await pedir('POST', `/_pagos/${ref}/resolver`, { desenlace: 'aprobada' });

    expect(recibidos[0]).toMatchObject({
      url: '/confirmacion',
      cuerpo: {
        x_ref_pagosim: ref,
        x_response: 'Aceptada',
        x_signature: expect.stringMatching(/^[a-f\d]{64}$/),
      },
    });
    const consulta = await pedir(
      'GET',
      `/api/pagosim/restpagos/transaction/response.json?ref_pagosim=${ref}`,
    );
    expect(consulta.cuerpo.data.x_response).toBe('Aceptada');
  });

  it('un mensaje al bot llega a la API y su respuesta queda en la bandeja', async () => {
    respuestaApi = { method: 'sendMessage', chat_id: '55', text: '¿En qué te ayudo?' };
    await pedir('POST', '/_telegram', { chat: 55, texto: '/start' });

    expect(recibidos[0]?.cabeceras['x-telegram-bot-api-secret-token']).toBe(
      'prueba_webhook_telegram',
    );
    expect(recibidos[0]?.cuerpo).toMatchObject({ message: { chat: { id: 55 }, text: '/start' } });
    const { cuerpo } = await pedir('GET', '/_mensajes?canal=telegram&para=55');
    expect(cuerpo[0].texto).toBe('¿En qué te ayudo?');
  });

  it('un mensaje de WhatsApp llega firmado', async () => {
    await pedir('POST', '/_whatsapp', { telefono: '573001234567', texto: 'Hola' });
    expect(recibidos[0]?.cabeceras['x-hub-signature-256']).toMatch(/^sha256=[a-f\d]{64}$/);
  });

  it('el captcha acepta solo tokens del widget emulado', async () => {
    const datos = Buffer.from(JSON.stringify({ accion: 'login_taller', sitio: 'localhost' }));
    const bueno = await pedir('POST', '/api/turnstile/siteverify', {
      response: `captcha_prueba.${datos.toString('base64url')}`,
    });
    expect(bueno.cuerpo).toEqual({ success: true, action: 'login_taller', hostname: 'localhost' });
    const malo = await pedir('POST', '/api/turnstile/siteverify', { response: 'otro' });
    expect(malo.cuerpo.success).toBe(false);
  });

  it('la bandeja escapa el contenido de los mensajes', async () => {
    await pedir('POST', '/api/correo/emails', { to: 'a@b.example', subject: '<script>x</script>' });
    const pagina = await (await fetch(base)).text();
    expect(pagina).toContain('&lt;script&gt;');
    expect(pagina).not.toContain('<script>x');
  });

  it('rechaza escrituras que llegan desde otro sitio web', async () => {
    const enviar = (origin: string) =>
      fetch(`${base}/api/correo/emails`, {
        method: 'POST',
        headers: { origin },
        body: JSON.stringify({ to: 'a@b.example', subject: 'Hola' }),
      });
    expect((await enviar('http://malo.example')).status).toBe(403);
    expect((await pedir('GET', '/_mensajes')).cuerpo).toEqual([]);
    expect((await enviar(base)).status).toBe(200);
  });

  it('el chat de Telegram solo enlaza direcciones http', async () => {
    const boton = (url: string) => ({ text: 'Abrir', url });
    await pedir('POST', '/api/telegram/bot1:x/sendMessage', {
      chat_id: 7,
      text: 'Hola',
      reply_markup: {
        inline_keyboard: [[boton('javascript:alert(1)'), boton('https://a.example')]],
      },
    });
    const pagina = await (await fetch(`${base}/telegram/chat?chat=7`)).text();
    expect(pagina).toContain('href="https://a.example"');
    expect(pagina).not.toContain('javascript:');
  });

  it('una ruta que no existe responde 404', async () => {
    expect((await pedir('GET', '/api/otro/x')).estado).toBe(404);
    expect((await pedir('GET', '/nada')).estado).toBe(404);
  });
});
