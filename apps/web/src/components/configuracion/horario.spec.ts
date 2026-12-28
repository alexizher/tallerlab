import { describe, expect, it } from 'vitest';
import { leerTurnos } from './horario';

describe('leerTurnos', () => {
  it('acepta comas o espacios, completa ceros, ordena y quita repetidos', () => {
    expect(leerTurnos('13:30, 8:30 10:30,8:30')).toEqual(['08:30', '10:30', '13:30']);
    expect(leerTurnos('  ')).toEqual([]);
    expect(leerTurnos('9')).toEqual(['09:00']);
  });
});
