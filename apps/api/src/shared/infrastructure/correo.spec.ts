import { Logger } from '@nestjs/common';
import { htmlDeTexto } from '../domain/correo-html.js';
import type { Env } from './config/env.js';
import { CorreoHttp } from './correo.js';

const mensaje = { para: 'ana@correo.example', asunto: 'Hola', texto: 'Texto' };

describe('CorreoHttp', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sin llave escribe en el log y no llama al servicio', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await new CorreoHttp({} as Env).enviar(mensaje);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('ana@correo.example'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('solo en desarrollo escribe el código OTP local para completar el registro', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const otp = { ...mensaje, asunto: 'Tu código de TallerLab', texto: 'Tu código es 123456.' };

    await new CorreoHttp({ NODE_ENV: 'development' } as Env).enviar(otp);
    await new CorreoHttp({ NODE_ENV: 'test' } as Env).enviar(otp);

    expect(warn).toHaveBeenNthCalledWith(1, expect.stringContaining('123456'));
    expect(warn).toHaveBeenNthCalledWith(2, expect.not.stringContaining('123456'));
  });

  it('con llave envía al servicio con el remitente configurado', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const env = {
      CORREO_API_KEY: 're_x',
      CORREO_REMITENTE: 'Taller <t@taller-ejemplo.example>',
      APP_URL: 'https://tallerlab.example',
    } as Env;

    await new CorreoHttp(env).enviar(mensaje);

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:4010/api/correo/emails',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer re_x' }),
        body: JSON.stringify({
          from: 'Taller <t@taller-ejemplo.example>',
          to: 'ana@correo.example',
          subject: 'Hola',
          text: 'Texto',
          html: htmlDeTexto('Hola', 'Texto', env.APP_URL),
        }),
      }),
    );
  });

  it('manda la clave que evita copias y deja el asunto en una línea', async () => {
    const fetchMock = vi.fn(async (_url: string, _peticion: RequestInit) => new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    const env = { CORREO_API_KEY: 're_x', APP_URL: 'https://tallerlab.example' } as Env;

    await new CorreoHttp(env).enviar({ ...mensaje, asunto: 'Uno\nDos', claveUnica: 'COBRO:1' });

    const peticion = fetchMock.mock.calls[0]?.[1];
    expect(peticion?.headers).toMatchObject({ 'Idempotency-Key': 'COBRO:1' });
    expect(JSON.parse(String(peticion?.body))).toMatchObject({ subject: 'Uno Dos' });
  });

  it('falla si el servicio de correo responde error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 422 })),
    );
    const env = { CORREO_API_KEY: 're_x', CORREO_REMITENTE: 't@taller-ejemplo.example' } as Env;

    await expect(new CorreoHttp(env).enviar(mensaje)).rejects.toThrow('El correo respondió 422');
  });
});
