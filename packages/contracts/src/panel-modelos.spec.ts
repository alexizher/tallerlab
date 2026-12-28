import { describe, expect, it } from 'vitest';
import { agregarModelo, guardarModelo } from './panel-modelos.js';

describe('guardarModelo', () => {
  const symbol = {
    tipo: 'CARRO',
    marca: ' Ribera ',
    modelo: 'Symbol   1.6',
    motor: null,
    cilindraje: 1598,
  };

  it('quita los espacios que sobran', () => {
    expect(guardarModelo.parse(symbol)).toMatchObject({ marca: 'Ribera', modelo: 'Symbol 1.6' });
  });

  it('rechaza un nombre vacío y un cilindraje que no corresponde al tipo', () => {
    expect(guardarModelo.safeParse({ ...symbol, modelo: '   ' }).success).toBe(false);
    expect(guardarModelo.safeParse({ ...symbol, cilindraje: 125 }).success).toBe(false);
    expect(agregarModelo.safeParse({ ...symbol, cilindraje: 125 }).success).toBe(false);
  });
});
