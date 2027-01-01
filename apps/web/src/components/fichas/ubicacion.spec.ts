import { describe, expect, it } from 'vitest';
import { direccionDeFicha, leerUbicacion } from './ubicacion';

const leer = (texto: string) => leerUbicacion(new URLSearchParams(texto));

describe('dirección de una ficha', () => {
  it('ida y vuelta conserva la ficha y la parte abierta', () => {
    const lugar = { ficha: 'nativa-cb190r', vista: 'torques' } as const;
    expect(leer(direccionDeFicha(lugar).split('?')[1] ?? '')).toEqual(lugar);
  });
  it('desde una orden lleva la orden', () => {
    expect(direccionDeFicha({ orden: 'abc', vista: 'kit' })).toBe(
      '/taller/fichas?orden=abc&vista=kit',
    );
  });
  it('sin ficha ni orden es el buscador, y una parte desconocida abre la primera', () => {
    expect(direccionDeFicha({})).toBe('/taller/fichas');
    expect(leer('ficha=x&vista=otra')).toEqual({ ficha: 'x', vista: 'mano' });
  });
});
