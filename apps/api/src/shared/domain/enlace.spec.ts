import {
  VIGENCIA_ENLACE_MOTO_DIAS,
  enlaceVigente,
  hashDeTokenEnlace,
  vencimientoEnlace,
} from './enlace.js';

const DIA_MS = 24 * 60 * 60 * 1000;
const ahora = new Date('2026-12-16T12:00:00Z');

describe('enlace de la moto', () => {
  it('vence 90 días después de generarse', () => {
    expect(VIGENCIA_ENLACE_MOTO_DIAS).toBe(90);
    expect(vencimientoEnlace(ahora).getTime() - ahora.getTime()).toBe(90 * DIA_MS);
  });

  it('renovar mueve el vencimiento a 90 días desde la renovación', () => {
    const renovado = vencimientoEnlace(new Date(ahora.getTime() + 60 * DIA_MS));
    expect(renovado.getTime()).toBe(ahora.getTime() + 150 * DIA_MS);
  });

  it('sirve antes de vencer y deja de servir al vencer', () => {
    const vence = vencimientoEnlace(ahora);
    expect(enlaceVigente(vence, new Date(vence.getTime() - 1))).toBe(true);
    expect(enlaceVigente(vence, vence)).toBe(false);
    expect(enlaceVigente(vence, new Date(vence.getTime() + DIA_MS))).toBe(false);
  });

  it('sin vencimiento no sirve', () => {
    expect(enlaceVigente(null, ahora)).toBe(false);
  });

  it('el hash es sha256 hexadecimal y no devuelve el token', () => {
    const hash = hashDeTokenEnlace('a'.repeat(32));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('a'.repeat(32));
    expect(hashDeTokenEnlace('a'.repeat(32))).toBe(hash);
    expect(hashDeTokenEnlace('b'.repeat(32))).not.toBe(hash);
  });
});
