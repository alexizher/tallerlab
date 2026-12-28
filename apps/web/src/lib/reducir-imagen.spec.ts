import { describe, expect, it } from 'vitest';
import { LADO_MAXIMO, medidaReducida } from './reducir-imagen';

describe('medida de la foto reducida', () => {
  it('lleva el lado mayor al máximo y conserva la proporción', () => {
    expect(medidaReducida(4000, 3000)).toEqual({ ancho: LADO_MAXIMO, alto: 1200 });
    expect(medidaReducida(3000, 4000)).toEqual({ ancho: 1200, alto: LADO_MAXIMO });
  });

  it('no agranda una foto que ya es pequeña', () => {
    expect(medidaReducida(800, 600)).toEqual({ ancho: 800, alto: 600 });
  });
});
