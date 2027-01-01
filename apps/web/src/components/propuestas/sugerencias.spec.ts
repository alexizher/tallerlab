import type { PiezaSugerida, RepuestoInventario } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { coincide, MAX_SUGERENCIAS, unirSugerencias } from './sugerencias';

const inventario = (id: string, nombre: string): RepuestoInventario => ({
  id,
  sku: id,
  codigos: [],
  nombre,
  marca: null,
  costoPromedio: null,
  precioVenta: 25000,
  stock: 3,
  stockMinimo: 1,
  bajoMinimo: false,
  vidaKm: 8000,
  vidaDias: null,
});
const catalogo = (codigo: string, descripcion: string, repuestoId?: string): PiezaSugerida => ({
  ref: '1',
  codigo,
  descripcion,
  cantidad: 1,
  repuesto: repuestoId
    ? {
        id: repuestoId,
        nombre: descripcion,
        precioVenta: 1,
        stock: 1,
        vidaKm: null,
        vidaDias: null,
      }
    : null,
});

describe('unirSugerencias', () => {
  it('pone primero el inventario y después lo que coincide del catálogo', () => {
    const lista = unirSugerencias(
      [inventario('r1', 'Pastillas delanteras')],
      [catalogo('A1', 'PASTILLA DE FRENO'), catalogo('B2', 'CADENA')],
      'pastilla',
    );
    expect(lista.map((s) => [s.origen, s.pieza])).toEqual([
      ['inventario', expect.objectContaining({ id: 'r1' })],
      ['catalogo', expect.objectContaining({ codigo: 'A1' })],
    ]);
  });

  it('no repite la pieza que ya salió del inventario ni la que está en dos sistemas', () => {
    const lista = unirSugerencias(
      [inventario('r1', 'Pastillas delanteras')],
      [
        catalogo('A1', 'PASTILLA DE FRENO', 'r1'),
        catalogo('C9', 'PASTILLA TRASERA'),
        catalogo('C9', 'PASTILLA TRASERA'),
      ],
      'pastilla',
    );
    expect(lista).toHaveLength(2);
  });

  it('sin catálogo funciona con el inventario', () => {
    expect(unirSugerencias([inventario('r1', 'Pastillas')], [], 'pastilla')).toHaveLength(1);
  });

  const deFicha = (nombre: string) => ({ nombre, marca: null, nota: null, vidaKm: 2500 });

  it('sin escribir ofrece todo lo de la ficha', () => {
    const lista = unirSugerencias([], [], '', [deFicha('Bujía CHISPAX'), deFicha('Cadena 428H')]);
    expect(lista.map((s) => s.origen)).toEqual(['ficha', 'ficha']);
  });

  it('al escribir pone la ficha entre el inventario y el catálogo', () => {
    const lista = unirSugerencias(
      [inventario('r1', 'Aceite motor Lubral')],
      [catalogo('A1', 'ACEITE MOTOR')],
      'aceite motor',
      [deFicha('Aceite de motor SAE 20W50'), deFicha('Cadena 428H')],
    );
    expect(lista.map((s) => s.origen)).toEqual(['inventario', 'ficha', 'catalogo']);
  });

  it('encuentra sin tildes y con las palabras en otro orden', () => {
    expect(coincide('Bujía CHISPAX D8-DEMO', 'chispax bujia')).toBe(true);
    expect(coincide('Bujía CHISPAX D8-DEMO', 'bujia chispal')).toBe(false);
  });

  it('con menos de tres letras no sugiere, y nunca pasa del máximo', () => {
    const muchas = Array.from({ length: 20 }, (_, i) => catalogo(`P${i}`, 'PASTILLA'));
    expect(unirSugerencias([], muchas, 'pa')).toEqual([]);
    expect(unirSugerencias([], muchas, 'pas')).toHaveLength(MAX_SUGERENCIAS);
  });
});
