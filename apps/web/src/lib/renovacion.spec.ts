import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorApi } from './api';
import {
  crearRenovador,
  enTurno,
  esFallaPasajera,
  recuperarConPaciencia,
  renovarOSalir,
} from './renovacion';

describe('crearRenovador', () => {
  it('varias peticiones vencidas a la vez comparten una sola renovación', async () => {
    const pedir = vi.fn().mockResolvedValue('sesion');
    const renovar = crearRenovador(pedir);

    const resultados = await Promise.all([renovar(), renovar(), renovar()]);

    expect(resultados).toEqual(['sesion', 'sesion', 'sesion']);
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('al terminar, bien o mal, la siguiente vuelve a pedir', async () => {
    const pedir = vi.fn().mockRejectedValueOnce(new TypeError('sin red')).mockResolvedValue('ok');
    const renovar = crearRenovador(pedir);

    await expect(renovar()).rejects.toThrow('sin red');

    await expect(renovar()).resolves.toBe('ok');
    expect(pedir).toHaveBeenCalledTimes(2);
  });
});

describe('enTurno', () => {
  it('cada tarea espera a la anterior, aunque esa falle', async () => {
    const pasos: string[] = [];
    let soltar = (): void => undefined;
    const renovacion = enTurno(async () => {
      pasos.push('renueva');
      await new Promise<void>((resolver) => (soltar = resolver));
      pasos.push('falla');
      throw new TypeError('sin red');
    }, null);
    const ingreso = enTurno(async () => pasos.push('entra'), null);
    await vi.waitFor(() => expect(pasos).toEqual(['renueva']));

    soltar();

    await expect(renovacion).rejects.toThrow('sin red');
    await ingreso;
    expect(pasos).toEqual(['renueva', 'falla', 'entra']);
  });
});

describe('esFallaPasajera', () => {
  it('sin red, con la API caída o con demasiadas peticiones, la sesión puede seguir viva', () => {
    expect(esFallaPasajera(new TypeError('Failed to fetch'))).toBe(true);
    for (const estado of [408, 429, 500, 502, 503, 504])
      expect(esFallaPasajera(new ErrorApi(estado, ''))).toBe(true);
  });

  it('un rechazo de la API sí termina la sesión', () => {
    for (const estado of [400, 401, 403, 404])
      expect(esFallaPasajera(new ErrorApi(estado, ''))).toBe(false);
    expect(esFallaPasajera(new Error('respuesta inesperada'))).toBe(false);
  });
});

describe('recuperarConPaciencia', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('insiste mientras la falla sea pasajera', async () => {
    const pedir = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('sin red'))
      .mockRejectedValueOnce(new ErrorApi(502, 'La API no responde'))
      .mockResolvedValue('sesion');
    const recuperada = recuperarConPaciencia(pedir, new AbortController().signal);

    await vi.runAllTimersAsync();

    await expect(recuperada).resolves.toBe('sesion');
    expect(pedir).toHaveBeenCalledTimes(3);
  });

  it('un 401 se responde de una vez, sin reintentos', async () => {
    const pedir = vi.fn().mockRejectedValue(new ErrorApi(401, 'Tu sesión terminó'));

    await expect(recuperarConPaciencia(pedir, new AbortController().signal)).rejects.toThrow(
      'Tu sesión terminó',
    );
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('deja de insistir cuando se cancela', async () => {
    const pedir = vi.fn().mockRejectedValue(new TypeError('sin red'));
    const control = new AbortController();
    const recuperada = recuperarConPaciencia(pedir, control.signal).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(0);

    control.abort();
    await vi.runAllTimersAsync();

    expect(await recuperada).toBeInstanceOf(TypeError);
    expect(pedir).toHaveBeenCalledTimes(1);
  });
});

describe('renovarOSalir', () => {
  function salidaDePrueba(pendiente: boolean) {
    let hay = pendiente;
    return { hay: () => hay, anotar: () => void (hay = true), olvidar: () => void (hay = false) };
  }

  it('sin salida pendiente, renueva', async () => {
    const cerrar = vi.fn();

    await expect(renovarOSalir(async () => 'sesion', cerrar, salidaDePrueba(false))).resolves.toBe(
      'sesion',
    );
    expect(cerrar).not.toHaveBeenCalled();
  });

  it('con una salida pendiente cierra la sesión y no la renueva', async () => {
    const renovar = vi.fn();
    const salida = salidaDePrueba(true);

    await expect(renovarOSalir(renovar, async () => null, salida)).rejects.toMatchObject({
      status: 401,
    });
    expect(renovar).not.toHaveBeenCalled();
    expect(salida.hay()).toBe(false);
  });

  it('si la salida vuelve a fallar, sigue pendiente', async () => {
    const renovar = vi.fn();
    const salida = salidaDePrueba(true);
    const sinRed = () => Promise.reject(new TypeError('sin red'));

    await expect(renovarOSalir(renovar, sinRed, salida)).rejects.toThrow('sin red');
    expect(renovar).not.toHaveBeenCalled();
    expect(salida.hay()).toBe(true);
  });
});
