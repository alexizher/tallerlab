import { beforeEach, describe, expect, it, vi } from 'vitest';
import { destinoTrasEntrar, recordarPagina } from './destino-tras-entrar';
import { guardarPendiente } from './reserva-pendiente';

describe('a dónde va el cliente al entrar', () => {
  beforeEach(() => {
    const datos = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => datos.get(k) ?? null,
      setItem: (k: string, v: string) => void datos.set(k, v),
      removeItem: (k: string) => void datos.delete(k),
    });
  });

  it('vuelve una sola vez a la página que abrió sin sesión', () => {
    recordarPagina('/mi-moto/orden/5b6b3f8e#recibo');

    expect(destinoTrasEntrar()).toBe('/mi-moto/orden/5b6b3f8e#recibo');
    expect(destinoTrasEntrar()).toBe('/mi-moto');
  });

  it('una reserva a medias va primero', () => {
    recordarPagina('/mi-moto/perfil');
    guardarPendiente({ paqueteId: null, fecha: '2030-01-07', inicio: '2030-01-07T14:00:00.000Z' });

    expect(destinoTrasEntrar()).toBe('/reservar');
  });

  it.each(['https://otro.co', '//otro.co', '/taller', '/mi-moto/../taller', '/mi-moto//otro.co'])(
    'no recuerda %s',
    (ruta) => {
      recordarPagina(ruta);
      expect(destinoTrasEntrar()).toBe('/mi-moto');
    },
  );
});
