import { describe, expect, it } from 'vitest';
import { buscarModelos, usoDelModelo } from './modelos-panel';

const catalogo = [
  { id: '1', tipo: 'CARRO', marca: 'Cóndor', modelo: 'C9', motor: 'GASOLINA', cilindraje: 1199 },
  {
    id: '2',
    tipo: 'MOTO',
    marca: 'Kuntur',
    modelo: 'KMAX 155',
    motor: 'GASOLINA',
    cilindraje: 155,
  },
] as const;

describe('buscarModelos', () => {
  it('busca por marca y modelo, sin mayúsculas ni tildes', () => {
    expect(buscarModelos(catalogo, 'condor c9').map((m) => m.id)).toEqual(['1']);
    expect(buscarModelos(catalogo, 'kmax').map((m) => m.id)).toEqual(['2']);
  });

  it('sin texto los devuelve completos', () => {
    expect(buscarModelos(catalogo, ' ')).toHaveLength(2);
  });
});

it('cuenta talleres y vehículos en singular y plural', () => {
  expect(usoDelModelo({ talleres: 1, vehiculos: 1 })).toBe('1 vehículo en 1 taller');
  expect(usoDelModelo({ talleres: 2, vehiculos: 5 })).toBe('5 vehículos en 2 talleres');
});
