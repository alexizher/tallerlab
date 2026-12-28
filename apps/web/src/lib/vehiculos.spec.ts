import { describe, expect, it } from 'vitest';
import {
  datosMotor,
  motorProbable,
  nivelAlLlegar,
  puntosDeRecepcion,
  rangoCilindraje,
  tipoProbable,
} from './vehiculos';

describe('puntosDeRecepcion', () => {
  it('la revisión de un carro no pide carenaje ni sillín, y la de una moto sí', () => {
    expect(puntosDeRecepcion('ABC123')).toContain('Vidrios y parabrisas');
    expect(puntosDeRecepcion('ABC123')).not.toContain('Sillín');
    expect(puntosDeRecepcion('ABC12D')).toContain('Sillín');
  });
});

describe('tipoProbable', () => {
  it('manda la placa; mientras está incompleta, lo que atiende el taller', () => {
    expect(tipoProbable('ABC123', 'AMBOS')).toBe('CARRO');
    expect(tipoProbable('AB', 'CARROS')).toBe('CARRO');
    expect(tipoProbable('AB', 'MOTOS')).toBe('MOTO');
    expect(tipoProbable('AB', 'AMBOS')).toBeNull();
  });
});

it('sin tipo conocido el campo de cilindraje admite los dos rangos', () => {
  expect(rangoCilindraje(null)).toEqual({ min: 50, max: 10_000 });
  expect(rangoCilindraje('CARRO')).toEqual({ min: 600, max: 10_000 });
});

it('de un eléctrico no se envía cilindraje', () => {
  const f = new FormData();
  f.set('motor', 'ELECTRICO');
  expect(datosMotor(f)).toEqual({ motor: 'ELECTRICO', cilindraje: null });
  f.set('motor', 'HIBRIDO');
  f.set('cilindraje', '1798');
  expect(datosMotor(f)).toEqual({ motor: 'HIBRIDO', cilindraje: 1798 });
  f.set('motor', '');
  expect(datosMotor(f)).toEqual({ motor: null, cilindraje: 1798 });
});

it('una moto se supone de gasolina; en un carro hay que escoger', () => {
  expect(motorProbable(null, 'MOTO')).toBe('GASOLINA');
  expect(motorProbable(null, 'CARRO')).toBe('');
  expect(motorProbable('ELECTRICO', 'MOTO')).toBe('ELECTRICO');
});

it('el nivel al llegar es de batería en un eléctrico y de tanque en los demás', () => {
  expect(nivelAlLlegar({ motor: 'ELECTRICO', gasolina: 63 })).toBe('batería en 63 %');
  expect(nivelAlLlegar({ motor: null, gasolina: 75 })).toBe('tanque en 3/4');
  expect(nivelAlLlegar({ motor: 'HIBRIDO', gasolina: 100 })).toBe('tanque lleno');
});
