import type { FichaTecnica } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { fichasParaMoto } from './fichas.js';

const ficha = (marca: string, modelo: string, variantes: string[] = []): FichaTecnica => ({
  tipo: 'MOTO',
  marca,
  modelo,
  variantes,
  datos: [],
  torques: [],
  mantenimiento: [],
});
const FICHAS = [
  ficha('Rodar', 'Centella NS 200'),
  ficha('Rodar', 'Centella NS 200 FI'),
  ficha('Rodar', 'Centella NS 160'),
  ficha('MXT', 'QTR 125'),
  ficha('MXT', 'QTR 200', ['QTX 200']),
];
const modelos = (marca: string, modelo: string) =>
  fichasParaMoto(FICHAS, marca, modelo).map((f) => f.modelo);

describe('fichasParaMoto', () => {
  it('encuentra el modelo aunque esté escrito sin espacios ni marca de línea', () => {
    expect(modelos('Rodar', 'ns200')).toEqual(['Centella NS 200']);
    expect(modelos('Rodar', 'Centella NS 160 2019')).toEqual(['Centella NS 160']);
  });
  it('la variante más precisa va primero', () => {
    expect(modelos('Rodar', 'Centella NS 200 FI ABS')).toEqual([
      'Centella NS 200 FI',
      'Centella NS 200',
    ]);
  });
  it('"Centella" escrito como marca se toma como Rodar', () => {
    expect(modelos('Centella', 'NS 200')).toEqual(['Centella NS 200']);
  });
  it('encuentra por variante', () => {
    expect(modelos('MXT', 'QTX 200')).toEqual(['QTR 200']);
  });
  it('un modelo que es línea y número no responde a otra moto del mismo cilindraje', () => {
    const lineas = [ficha('Rodar', 'Centella 150'), ficha('Rodar', 'Centella 150 BS IV')];
    const buscar = (marca: string, modelo: string) =>
      fichasParaMoto(lineas, marca, modelo).map((f) => f.modelo);
    expect(buscar('Rodar', 'Centella 150 2015')).toEqual(['Centella 150']);
    expect(buscar('Centella', '150')).toEqual(['Centella 150']);
    expect(buscar('Rodar', 'Centella 150 BS IV')).toEqual(['Centella 150 BS IV', 'Centella 150']);
    for (const otra of ['Sendero 150', 'Centella NS 150', 'Centella 150 NS', 'Centella AS150']) {
      expect(buscar('Rodar', otra), otra).toEqual([]);
    }
  });
  it('el número del modelo no puede ser parte de otro número', () => {
    const kuntur = [ficha('Kuntur', 'R3')];
    expect(fichasParaMoto(kuntur, 'Kuntur', 'KR-R3 2019')).toHaveLength(1);
    expect(fichasParaMoto(kuntur, 'Kuntur', 'XSR300')).toEqual([]);
  });
  it('no cruza marcas ni cilindrajes', () => {
    expect(modelos('Kuntur', 'QTR 125')).toEqual([]);
    expect(modelos('MXT', 'QTR 150')).toEqual([]);
  });
});
