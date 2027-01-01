import { describe, expect, it } from 'vitest';
import { leerWhatsapp, tocaPedirWhatsapp } from './aviso-whatsapp';

const DIA = 86_400_000;
const AHORA = Date.UTC(2026, 11, 31);
const sinNumero = { whatsapp: null };

describe('tocaPedirWhatsapp', () => {
  it('pregunta solo si el taller no tiene número', () => {
    expect(tocaPedirWhatsapp(sinNumero, null, AHORA)).toBe(true);
    expect(tocaPedirWhatsapp({ whatsapp: '3001234567' }, null, AHORA)).toBe(false);
  });

  it('"Ahora no" lo calla tres días', () => {
    expect(tocaPedirWhatsapp(sinNumero, String(AHORA - 2 * DIA), AHORA)).toBe(false);
    expect(tocaPedirWhatsapp(sinNumero, String(AHORA - 3 * DIA), AHORA)).toBe(true);
  });

  it('una fecha guardada que no se entiende no lo calla para siempre', () => {
    expect(tocaPedirWhatsapp(sinNumero, 'visto', AHORA)).toBe(true);
  });
});

describe('leerWhatsapp', () => {
  it('acepta el número como lo escriba la persona', () => {
    expect(leerWhatsapp('+57 300 123 4567')).toBe('3001234567');
  });

  it('rechaza un fijo o un número incompleto', () => {
    expect(leerWhatsapp('604 123 4567')).toBeNull();
    expect(leerWhatsapp('300123')).toBeNull();
  });
});
