import { horario, puedeRecibirReservas } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import {
  HORARIO_SUGERIDO,
  leerPesos,
  pasoActual,
  pasosPendientes,
  serviciosIniciales,
  siguientePaso,
} from './primeros-pasos';

describe('primeros pasos', () => {
  it('quedan pendientes los que no están hechos ni omitidos', () => {
    expect(pasosPendientes({ hechos: ['MOTO', 'HORARIO'], omitidos: ['EQUIPO'] })).toEqual([
      'ENLACE',
      'SERVICIOS',
      'PAGO',
    ]);
  });

  it('muestra el paso escogido y, cuando ya se hizo, el que sigue', () => {
    expect(pasoActual(['ENLACE', 'PAGO'], 'PAGO')).toBe('PAGO');
    expect(pasoActual(['MOTO', 'SERVICIOS'], 'HORARIO')).toBe('SERVICIOS');
    expect(pasoActual(['ENLACE'], 'PAGO')).toBe('ENLACE');
    expect(pasoActual(['MOTO', 'PAGO'], null)).toBe('MOTO');
    expect(pasoActual([], null)).toBeNull();
  });

  it('"Ahora no" pasa al siguiente y después del último vuelve al primero', () => {
    expect(siguientePaso(['MOTO', 'HORARIO'], 'MOTO')).toBe('HORARIO');
    expect(siguientePaso(['MOTO', 'HORARIO'], 'HORARIO')).toBe('MOTO');
  });

  it('el horario sugerido es válido y alcanza para recibir reservas', () => {
    expect(horario.safeParse(HORARIO_SUGERIDO).success).toBe(true);
    expect(puedeRecibirReservas(HORARIO_SUGERIDO, 1)).toBe(true);
  });

  it('un taller de carros no recibe el kit de arrastre', () => {
    const nombres = (v: 'MOTOS' | 'CARROS') => serviciosIniciales(v).map((s) => s.nombre);
    expect(nombres('CARROS')).not.toContain('Kit de arrastre');
    expect(nombres('MOTOS')).toContain('Kit de arrastre');
  });

  it('lee el precio como lo escriba la persona', () => {
    expect(leerPesos('$ 20.000')).toBe(20000);
    expect(leerPesos('')).toBeNull();
  });
});
