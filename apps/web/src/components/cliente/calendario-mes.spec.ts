import { describe, expect, it } from 'vitest';
import { celdasDelMes, moverMes } from './calendario-mes';

describe('calendario del mes', () => {
  it('diciembre de 2026 empieza en martes: dos huecos antes del 1', () => {
    const celdas = celdasDelMes('2026-12');
    expect(celdas.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(celdas.at(-1)).toBe('2026-12-31');
  });

  it('febrero de 2028 es bisiesto', () => {
    expect(celdasDelMes('2028-02').at(-1)).toBe('2028-02-29');
  });

  it('pasa de año al moverse', () => {
    expect(moverMes('2026-12', 1)).toBe('2027-01');
    expect(moverMes('2027-01', -1)).toBe('2026-12');
  });
});
