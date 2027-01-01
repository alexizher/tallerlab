import { describe, expect, it } from 'vitest';
import { conCodigo, enFrase } from './codigos';

const aceite = { sku: 'ACE-1', codigos: ['7701', '7702'] };
const filtro = { sku: '7703', codigos: ['ABC-9'] };

describe('conCodigo', () => {
  it('encuentra el repuesto por el SKU o por un código adicional', () => {
    expect(conCodigo([aceite, filtro], '7703')).toBe(filtro);
    expect(conCodigo([aceite, filtro], '7702')).toBe(aceite);
  });

  it('no distingue mayúsculas ni espacios en los extremos', () => {
    expect(conCodigo([aceite, filtro], ' abc-9 ')).toBe(filtro);
  });

  it('no acepta un código parecido', () => {
    expect(conCodigo([aceite, filtro], '770')).toBeUndefined();
  });
});

describe('enFrase', () => {
  it('deja solo la primera letra en mayúscula', () => {
    expect(enFrase('VALVULA DE ADMISION')).toBe('Valvula de admision');
  });
});
