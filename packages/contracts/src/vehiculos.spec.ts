import { describe, expect, it } from 'vitest';
import { nivelValido } from './ordenes.js';
import {
  atiende,
  cilindrajeValido,
  describirMotor,
  ejemploPlaca,
  motorizacionValida,
  tipoDeVehiculo,
} from './vehiculos.js';

describe('tipoDeVehiculo', () => {
  it.each([
    ['ABC123', 'CARRO'],
    [' abc-123 ', 'CARRO'],
    ['ABC12D', 'MOTO'],
    ['abc 12', 'MOTO'],
  ])('reconoce %s como %s', (placa, tipo) => {
    expect(tipoDeVehiculo(placa)).toBe(tipo);
  });

  it.each(['', 'ABC', 'AB1234', '123ABC', 'ABC1234', 'ABC1D2'])('no reconoce "%s"', (placa) => {
    expect(tipoDeVehiculo(placa)).toBeNull();
  });
});

describe('atiende', () => {
  it('un taller de un solo tipo rechaza el otro y uno de ambos los recibe', () => {
    expect(atiende('MOTOS', 'MOTO')).toBe(true);
    expect(atiende('MOTOS', 'CARRO')).toBe(false);
    expect(atiende('CARROS', 'CARRO')).toBe(true);
    expect(atiende('CARROS', 'MOTO')).toBe(false);
    expect(atiende('AMBOS', 'MOTO') && atiende('AMBOS', 'CARRO')).toBe(true);
  });
});

describe('cilindrajeValido', () => {
  it.each([
    ['MOTO', 50, true],
    ['MOTO', 49, false],
    ['MOTO', 2501, false],
    ['CARRO', 4000, true],
    ['CARRO', 125, false],
    ['CARRO', 10_001, false],
  ] as const)('%s de %i cc: %s', (tipo, cc, valido) => {
    expect(cilindrajeValido(tipo, cc)).toBe(valido);
  });
});

it('el ejemplo de placa es del tipo que atiende el taller', () => {
  expect(ejemploPlaca('MOTOS')).toBe('ABC12D');
  expect(ejemploPlaca('CARROS')).toBe('ABC123');
  expect(ejemploPlaca('AMBOS')).toBe('ABC123 o ABC12D');
});

describe('motorizacionValida', () => {
  it.each([
    ['CARRO', 'ELECTRICO', null, true],
    ['MOTO', 'ELECTRICO', null, true],
    ['CARRO', 'ELECTRICO', 1598, false],
    ['CARRO', 'HIBRIDO', 1798, true],
    ['CARRO', 'HIBRIDO', null, false],
    ['CARRO', null, 1598, true],
    ['CARRO', null, null, false],
    ['MOTO', 'GASOLINA', 4000, false],
  ] as const)('%s %s de %s cc: %s', (tipo, motor, cilindraje, valida) => {
    expect(motorizacionValida(tipo, { motor, cilindraje })).toBe(valida);
  });
});

it('describe el motor sin repetir que es de gasolina', () => {
  expect(describirMotor({ motor: 'GASOLINA', cilindraje: 155 })).toBe('155 cc');
  expect(describirMotor({ motor: null, cilindraje: 155 })).toBe('155 cc');
  expect(describirMotor({ motor: 'HIBRIDO', cilindraje: 1798 })).toBe('1798 cc, híbrido');
  expect(describirMotor({ motor: 'ELECTRICO', cilindraje: null })).toBe('eléctrico');
});

it('el tanque va por cuartos y la batería en cualquier porcentaje', () => {
  expect(nivelValido('ELECTRICO', 63)).toBe(true);
  expect(nivelValido('HIBRIDO', 63)).toBe(false);
  expect(nivelValido(null, 75)).toBe(true);
});
