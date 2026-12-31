import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const enviados: Record<string, unknown>[] = [];

beforeEach(() => {
  vi.resetModules();
  enviados.length = 0;
  const guardado = new Map<string, string>();
  vi.stubGlobal('window', { location: { pathname: '/cotizacion/secreto' } });
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => void guardado.set(k, v),
  });
  vi.stubGlobal('navigator', {
    sendBeacon: (_ruta: string, cuerpo: Blob) => {
      void cuerpo.text().then((t) => enviados.push(JSON.parse(t)));
      return true;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('registro del navegador', () => {
  it('usa la misma visita en toda la pestaña y no envía el token de la ruta', async () => {
    const { idVisita, registrarPagina } = await import('./registro');
    registrarPagina('/cotizacion/secreto');
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toEqual({
      tipo: 'pagina',
      visita: idVisita(),
      pagina: '/cotizacion/:token',
    });
    expect(idVisita()).toBe(idVisita());
  });

  it('envía una sola vez el mismo error y le quita los datos personales', async () => {
    const { registrarError } = await import('./registro');
    registrarError(new Error('falló ana@correo.example'));
    registrarError(new Error('falló ana@correo.example'));
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toMatchObject({ tipo: 'error', mensaje: 'Error: falló [correo]' });
  });

  it('envía cada rechazo de tarjeta, aunque el motivo se repita', async () => {
    const { registrarTarjetaRechazada } = await import('./registro');
    registrarTarjetaRechazada('Datos inválidos 4111111111111111, cvc 123');
    registrarTarjetaRechazada('Datos inválidos 4111111111111111, cvc 123');
    await vi.waitFor(() => expect(enviados).toHaveLength(2));
    expect(enviados[0]).toMatchObject({
      tipo: 'tarjeta-rechazada',
      motivo: 'Datos inválidos [número], cvc ###',
    });
  });

  it('sigue funcionando si el navegador bloquea el almacenamiento', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new DOMException('bloqueado', 'SecurityError');
      },
    });
    const { idVisita } = await import('./registro');
    expect(idVisita()).toMatch(/^[0-9a-f-]{36}$/);
    expect(idVisita()).toBe(idVisita());
  });
});
