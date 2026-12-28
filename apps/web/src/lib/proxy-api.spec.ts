import { describe, expect, it, vi } from 'vitest';
import { esDominioRaiz, reenviarAApi, tallerDelHost } from './proxy-api';

const API = 'https://api.ejemplo.test';

function fetchQueResponde(respuesta: Response) {
  return vi.fn<typeof fetch>().mockResolvedValue(respuesta);
}

describe('reenviarAApi', () => {
  it('quita el prefijo /api y conserva la ruta y la consulta', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/ordenes/12?estado=ABIERTA');

    await reenviarAApi(peticion, API, fetchFalso);

    const [url] = fetchFalso.mock.calls[0]!;
    expect(String(url)).toBe('https://api.ejemplo.test/ordenes/12?estado=ABIERTA');
  });

  it('manda la IP real con el secreto y descarta las que invente el navegador', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/auth/login', {
      headers: {
        'x-real-ip': '198.51.100.7',
        'x-cliente-ip': '1.1.1.1',
        'x-proxy-secreto': 'inventado',
      },
    });

    await reenviarAApi(peticion, API, fetchFalso, 'secreto-del-proxy');

    const cabeceras = new Headers(fetchFalso.mock.calls[0]![1]!.headers);
    expect(cabeceras.get('x-cliente-ip')).toBe('198.51.100.7');
    expect(cabeceras.get('x-proxy-secreto')).toBe('secreto-del-proxy');
  });

  it('sin secreto no manda la IP ni deja pasar las del navegador', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/auth/login', {
      headers: { 'x-real-ip': '198.51.100.7', 'x-cliente-ip': '1.1.1.1' },
    });

    await reenviarAApi(peticion, API, fetchFalso);

    const cabeceras = new Headers(fetchFalso.mock.calls[0]![1]!.headers);
    expect(cabeceras.get('x-cliente-ip')).toBeNull();
  });

  it('reenvía método, cuerpo, cookie y autorización', async () => {
    const fetchFalso = fetchQueResponde(new Response(null, { status: 204 }));
    const peticion = new Request('https://front.test/api/sesion', {
      method: 'POST',
      body: JSON.stringify({ correo: 'a@b.example' }),
      headers: {
        'content-type': 'application/json',
        cookie: 'sesion=abc',
        authorization: 'Bearer t',
      },
    });

    await reenviarAApi(peticion, API, fetchFalso);

    const [, init] = fetchFalso.mock.calls[0]!;
    const cabeceras = new Headers(init?.headers);
    expect(init?.method).toBe('POST');
    expect(await new Response(init?.body).text()).toBe('{"correo":"a@b.example"}');
    expect(cabeceras.get('cookie')).toBe('sesion=abc');
    expect(cabeceras.get('authorization')).toBe('Bearer t');
    expect(cabeceras.get('host')).toBeNull();
  });

  it('devuelve el estado, el cuerpo y todas las cookies que pone la API', async () => {
    const cabeceras = new Headers({ 'content-type': 'application/json' });
    cabeceras.append('set-cookie', 'sesion=nueva; HttpOnly; SameSite=Strict');
    cabeceras.append('set-cookie', 'refresco=r; HttpOnly');
    const fetchFalso = fetchQueResponde(
      new Response('{"ok":true}', { status: 201, headers: cabeceras }),
    );

    const respuesta = await reenviarAApi(
      new Request('https://front.test/api/sesion'),
      API,
      fetchFalso,
    );

    expect(respuesta.status).toBe(201);
    expect(await respuesta.text()).toBe('{"ok":true}');
    expect(respuesta.headers.getSetCookie()).toEqual([
      'sesion=nueva; HttpOnly; SameSite=Strict',
      'refresco=r; HttpOnly',
    ]);
  });

  it('no pide cuerpo en GET', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));

    await reenviarAApi(new Request('https://front.test/api/health'), API, fetchFalso);

    const [, init] = fetchFalso.mock.calls[0]!;
    expect(init?.body).toBeUndefined();
  });

  it('responde 502 cuando la API no contesta', async () => {
    const fetchFalso = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'));
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const respuesta = await reenviarAApi(
      new Request('https://front.test/api/cotizacion/secreto?x=1'),
      API,
      fetchFalso,
    );

    expect(respuesta.status).toBe(502);
    expect(JSON.parse(String(registro.mock.calls[0]?.[0]))).toMatchObject({
      evento: 'error-proxy',
      metodo: 'GET',
      ruta: '/cotizacion/:token',
      mensaje: 'La API no respondió: fetch failed',
    });
    expect(await respuesta.json()).toEqual({ message: 'La API no responde' });
  });

  it('manda X-Taller con el subdominio y descarta el que invente el navegador', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/clientes', {
      headers: { host: 'tallerlab.localhost:3001', 'x-taller': 'otro-taller' },
    });

    await reenviarAApi(peticion, API, fetchFalso);

    expect(new Headers(fetchFalso.mock.calls[0]![1]!.headers).get('x-taller')).toBe('tallerlab');
  });

  it('ignora x-forwarded-host: el taller sale solo del host', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/clientes', {
      headers: { host: 'tallerlab.localhost:3001', 'x-forwarded-host': 'otro.localhost' },
    });

    await reenviarAApi(peticion, API, fetchFalso, undefined, 'localhost');

    expect(new Headers(fetchFalso.mock.calls[0]![1]!.headers).get('x-taller')).toBe('tallerlab');
  });

  it('sin subdominio no manda X-Taller aunque el navegador lo mande', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/clientes', {
      headers: { host: 'localhost:3001', 'x-taller': 'otro-taller' },
    });

    await reenviarAApi(peticion, API, fetchFalso);

    expect(new Headers(fetchFalso.mock.calls[0]![1]!.headers).has('x-taller')).toBe(false);
  });

  it('usa DOMINIO_BASE para sacar el taller', async () => {
    const fetchFalso = fetchQueResponde(new Response('{}'));
    const peticion = new Request('https://front.test/api/clientes', {
      headers: { host: 'taller-uno.tallerlab.example' },
    });

    await reenviarAApi(peticion, API, fetchFalso, undefined, 'tallerlab.example');

    expect(new Headers(fetchFalso.mock.calls[0]![1]!.headers).get('x-taller')).toBe('taller-uno');
  });
});

describe('tallerDelHost', () => {
  it('lee el subdominio de los dominios base y rechaza lo demás', () => {
    expect(tallerDelHost('tallerlab.localhost:3001')).toBe('tallerlab');
    expect(tallerDelHost('Taller-Dos.TALLERLAB.example', 'localhost,tallerlab.example')).toBe(
      'taller-dos',
    );
    expect(tallerDelHost('localhost:3001')).toBeNull();
    expect(tallerDelHost('a.b.localhost')).toBeNull();
    expect(tallerDelHost('x.otro.com')).toBeNull();
    expect(tallerDelHost('-malo.localhost')).toBeNull();
    expect(tallerDelHost(null)).toBeNull();
  });
});

describe('esDominioRaiz', () => {
  it('solo acepta hosts que coinciden con un dominio base', () => {
    expect(esDominioRaiz('localhost:3001')).toBe(true);
    expect(esDominioRaiz('TallerLab.example', 'localhost, tallerlab.example')).toBe(true);
    expect(esDominioRaiz('demo.tallerlab.example', 'tallerlab.example')).toBe(false);
    expect(esDominioRaiz('otro.example', 'tallerlab.example')).toBe(false);
    expect(esDominioRaiz(null)).toBe(false);
  });
});
