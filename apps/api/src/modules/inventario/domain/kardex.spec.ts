import {
  costoPromedio,
  cruzoMinimo,
  StockInsuficienteError,
  stockTras,
} from '../../../shared/domain/kardex.js';

describe('kardex', () => {
  it('pondera el costo por las cantidades', () => {
    expect(costoPromedio(10, 1000, 10, 2000)).toBe(1500);
    expect(costoPromedio(3, 1000, 1, 2000)).toBe(1250);
  });

  it('sin existencias toma el costo de la compra', () => {
    expect(costoPromedio(0, 9999, 5, 1200)).toBe(1200);
  });

  it('el stock nunca queda negativo', () => {
    expect(stockTras('r', 2, -2)).toBe(0);
    expect(() => stockTras('r', 1, -1.5)).toThrow(StockInsuficienteError);
  });

  it('avisa solo al cruzar el mínimo', () => {
    expect(cruzoMinimo(6, 5, 5)).toBe(true);
    expect(cruzoMinimo(5, 4, 5)).toBe(false);
    expect(cruzoMinimo(1, 0, 0)).toBe(false);
  });
});
