import { describe, expect, it } from 'vitest';
import { horasAMinutos, textoDuracion } from './formato';

describe('duración de un servicio', () => {
  it('pasa las horas que escribe el taller a minutos', () => {
    expect(horasAMinutos('1,5')).toBe(90);
    expect(horasAMinutos('2')).toBe(120);
    expect(horasAMinutos('0.5')).toBe(30);
  });

  it('la muestra en horas', () => {
    expect(textoDuracion(30)).toBe('media hora');
    expect(textoDuracion(60)).toBe('1 hora');
    expect(textoDuracion(90)).toBe('1,5 horas');
    expect(textoDuracion(120)).toBe('2 horas');
    expect(textoDuracion(75)).toBe('1 h 15 min');
  });
});
