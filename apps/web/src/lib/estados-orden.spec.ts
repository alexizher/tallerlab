import { describe, expect, it } from 'vitest';
import { COLUMNAS_TABLERO, ESTADO } from './estados-orden';

describe('columnas del tablero', () => {
  it('muestra la orden pagada hasta que se entrega', () => {
    expect(COLUMNAS_TABLERO.at(-1)).toBe('PAGADA');
    expect(ESTADO.PAGADA.taller).toBe('Pagada, falta entregar');
  });

  it('no muestra las órdenes cerradas', () => {
    expect(COLUMNAS_TABLERO).not.toContain('ENTREGADA');
    expect(COLUMNAS_TABLERO).not.toContain('CANCELADA');
  });
});
