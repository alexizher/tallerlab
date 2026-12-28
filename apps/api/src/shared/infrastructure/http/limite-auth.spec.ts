import { describe, expect, it } from 'vitest';
import { limiteAuthPorMinuto } from './limite-auth.js';

describe('límite de intentos de autenticación', () => {
  it('deja 5 por minuto cuando no se configura', () => {
    expect(limiteAuthPorMinuto(undefined)).toBe(5);
  });

  it('usa el valor configurado', () => {
    expect(limiteAuthPorMinuto('50')).toBe(50);
  });

  it('ignora valores que no son un entero positivo', () => {
    for (const valor of ['', '0', '-3', '2.5', 'muchos']) {
      expect(limiteAuthPorMinuto(valor)).toBe(5);
    }
  });
});
