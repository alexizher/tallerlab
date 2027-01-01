import { describe, expect, it } from 'vitest';
import { errorReferencia } from './campo-referencia';

describe('referencia de la transferencia', () => {
  it.each(['', '   ', 'M12345-9', ' 4471 '])('acepta "%s"', (valor) => {
    expect(errorReferencia(valor)).toBeNull();
  });

  it.each(['123', 'M 123 45', 'M.123'])('explica qué corregir en "%s"', (valor) => {
    expect(errorReferencia(valor)).toContain('entre 4 y 40');
  });
});
