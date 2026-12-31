import { describe, expect, it } from 'vitest';
import { duracion } from './tiempos';

describe('duración en palabras', () => {
  it.each([
    [0, '0 min'],
    [0.75, '45 min'],
    [0.999, '1 h'],
    [3, '3 h'],
    [3.334, '3 h 20 min'],
    [24, '1 día'],
    [53, '2 días 5 h'],
    [47.9, '2 días'],
  ])('%s horas es "%s"', (horas, texto) => {
    expect(duracion(horas)).toBe(texto);
  });
});
