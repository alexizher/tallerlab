import { describe, expect, it } from 'vitest';
import { modelosDelTipo, modelosDeMarca } from './campos-marca-modelo';

const catalogo = [
  { tipo: 'MOTO', marca: 'MXT', modelo: 'BRS 125', motor: 'GASOLINA', cilindraje: 125 },
  { tipo: 'MOTO', marca: 'Kuntur', modelo: 'KMAX 155', motor: 'GASOLINA', cilindraje: 155 },
  { tipo: 'CARRO', marca: 'Nativa', modelo: 'Civil', motor: 'GASOLINA', cilindraje: 1799 },
  { tipo: 'MOTO', marca: 'Nativa', modelo: 'NB 125F', motor: 'GASOLINA', cilindraje: 125 },
] as const;

describe('modelosDelTipo', () => {
  it('para un carro no sugiere motos de la misma marca', () => {
    const carros = modelosDelTipo(catalogo, 'CARRO');
    expect(modelosDeMarca(carros, 'Nativa').map((m) => m.modelo)).toEqual(['Civil']);
  });

  it('sin saber el tipo sugiere todo', () => {
    expect(modelosDelTipo(catalogo, null)).toHaveLength(catalogo.length);
  });
});

describe('modelosDeMarca', () => {
  it('filtra por marca sin importar mayúsculas ni espacios', () => {
    expect(modelosDeMarca(catalogo, ' kuntur ').map((m) => m.modelo)).toEqual(['KMAX 155']);
  });

  it('sin marca no sugiere nada', () => {
    expect(modelosDeMarca(catalogo, '')).toEqual([]);
  });
});
