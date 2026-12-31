import { describe, expect, it } from 'vitest';
import type { Horario } from './configuracion.js';
import { omitirPasos, puedeRecibirReservas } from './primeros-pasos.js';

const cerrado: Horario = Array.from({ length: 7 }, (_, dia) => ({ dia, cerrado: true as const }));
const abierto: Horario = cerrado.map((d) =>
  d.dia === 1 ? { dia: 1, abre: '08:00', cierra: '18:00' } : d,
);

describe('puedeRecibirReservas', () => {
  it('pide un día abierto y un puesto activo', () => {
    expect(puedeRecibirReservas(abierto, 1)).toBe(true);
    expect(puedeRecibirReservas(abierto, 0)).toBe(false);
    expect(puedeRecibirReservas(null, 1)).toBe(false);
  });

  it('un horario con todos los días cerrados no recibe reservas', () => {
    expect(puedeRecibirReservas(cerrado, 1)).toBe(false);
  });
});

describe('omitirPasos', () => {
  it('rechaza una lista vacía o un paso que no existe', () => {
    expect(omitirPasos.safeParse({ pasos: [] }).success).toBe(false);
    expect(omitirPasos.safeParse({ pasos: ['LOGO'] }).success).toBe(false);
  });
});
