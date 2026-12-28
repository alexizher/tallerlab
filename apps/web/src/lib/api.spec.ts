import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { mensajeDeError, peticion } from './api';
import { estaEnSoloLectura } from './solo-lectura';

describe('mensaje de error de la API', () => {
  it('usa el mensaje que manda la API', () => {
    expect(mensajeDeError(409, { message: 'La orden cambió' })).toBe('La orden cambió');
  });

  it('explica cuando el envío pesa demasiado', () => {
    expect(mensajeDeError(413, null)).toMatch(/pesan demasiado/);
  });

  it('usa un mensaje genérico cuando no hay otro', () => {
    expect(mensajeDeError(500, null)).toBe('No se pudo completar la acción');
  });
});

describe('configuración de Turnstile antes del ingreso', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mantiene el ingreso local cuando no hay claves configuradas', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ siteKey: null }))
      .mockResolvedValueOnce(Response.json(null));
    vi.stubGlobal('fetch', fetch);
    await expect(
      peticion('/auth/login', z.null(), { metodo: 'POST', cuerpo: {} }),
    ).resolves.toBeNull();
    expect(fetch.mock.calls.map(([ruta]) => ruta)).toEqual([
      '/api/plataforma/turnstile',
      '/api/auth/login',
    ]);
    expect(fetch.mock.calls[1]?.[1].headers).not.toHaveProperty('x-turnstile-token');
  });

  it('detiene el envío de credenciales si falla la configuración', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal('fetch', fetch);
    await expect(peticion('/auth/login', z.null(), { metodo: 'POST', cuerpo: {} })).rejects.toThrow(
      /verificación de seguridad/,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('tiempo límite de una petición', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('corta la espera y avisa cuando la API no contesta a tiempo', async () => {
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_ok, falla) => {
          init.signal?.addEventListener('abort', () => falla(init.signal?.reason));
        }),
    );

    const promesa = peticion('/ordenes/x/transiciones', z.unknown(), {
      metodo: 'POST',
      cuerpo: {},
      limiteMs: 10,
    });

    await expect(promesa).rejects.toMatchObject({ status: 408, message: /no respondió/ });
  });

  it('sin límite no le pone señal a la petición', async () => {
    let recibida: RequestInit | undefined;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      recibida = init;
      return Promise.resolve(new Response('null'));
    });

    await peticion('/ordenes', z.null());

    expect(recibida?.signal).toBeUndefined();
  });
});

describe('progreso de subida de archivos', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('informa el progreso y acepta una respuesta sin cuerpo', async () => {
    class XMLHttpRequestFalso extends EventTarget {
      readonly upload = new EventTarget();
      status = 204;
      statusText = 'No Content';
      timeout = 0;
      withCredentials = false;

      open() {}
      setRequestHeader() {}
      getAllResponseHeaders() {
        return '';
      }
      send() {
        const progreso = Object.assign(new Event('progress'), {
          lengthComputable: true,
          loaded: 25,
          total: 100,
        });
        this.upload.dispatchEvent(progreso);
        this.dispatchEvent(new Event('load'));
      }
    }
    vi.stubGlobal('XMLHttpRequest', XMLHttpRequestFalso);
    const alProgresar = vi.fn();
    const cuerpo = new FormData();
    cuerpo.append('comprobante', new Blob(['imagen']), 'comprobante.png');

    await expect(
      peticion('/ordenes/1/comprobante', z.null(), {
        metodo: 'PUT',
        cuerpo,
        alProgresar,
      }),
    ).resolves.toBeNull();

    expect(alProgresar).toHaveBeenCalledWith(25);
  });
});

describe('errores de plan', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('invita a subir de plan cuando la API responde LIMITE_DEL_PLAN o PLAN_SIN_FUNCION', async () => {
    for (const code of ['LIMITE_DEL_PLAN', 'PLAN_SIN_FUNCION']) {
      vi.stubGlobal('fetch', async () =>
        Response.json(
          { statusCode: 403, code, message: 'Tu plan no lo incluye.' },
          { status: 403 },
        ),
      );

      await expect(
        peticion('/bahias', z.unknown(), { metodo: 'POST', cuerpo: {} }),
      ).rejects.toMatchObject({
        status: 403,
        message: 'Tu plan no lo incluye. Sube de plan para seguir.',
      });
    }
  });

  it('un 403 sin código de plan conserva su mensaje', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ statusCode: 403, message: 'No tienes permiso' }, { status: 403 }),
    );

    await expect(peticion('/bahias', z.unknown())).rejects.toMatchObject({
      message: 'No tienes permiso',
    });
  });
});

describe('taller en solo lectura', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('prende el aviso de pago cuando la API responde TALLER_SOLO_LECTURA', async () => {
    expect(estaEnSoloLectura()).toBe(false);
    vi.stubGlobal('fetch', async () =>
      Response.json(
        { statusCode: 403, code: 'TALLER_SOLO_LECTURA', message: 'Tu suscripción venció.' },
        { status: 403 },
      ),
    );

    await expect(
      peticion('/bahias', z.unknown(), { metodo: 'POST', cuerpo: {} }),
    ).rejects.toMatchObject({ status: 403, message: 'Tu suscripción venció.' });

    expect(estaEnSoloLectura()).toBe(true);
  });
});
