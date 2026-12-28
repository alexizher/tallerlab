import { describe, expect, it } from 'vitest';
import { startDeReservas } from './telegram.js';

describe('enlace de Telegram para reservar', () => {
  it('lleva el subdominio del taller', () => {
    expect(startDeReservas('taller-demo')).toBe('reservar-taller-demo');
  });

  it('un subdominio que no cabe en los 64 caracteres de Telegram no tiene enlace', () => {
    expect(startDeReservas('a'.repeat(55))).toHaveLength(64);
    expect(startDeReservas('a'.repeat(56))).toBeNull();
  });
});
