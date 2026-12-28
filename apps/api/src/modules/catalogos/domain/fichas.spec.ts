import type { FichaTecnica } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { fichasParaMoto } from './fichas.js';

const ficha = (marca: string, modelo: string, variantes: string[] = []): FichaTecnica => ({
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
  it('no cruza marcas ni cilindrajes', () => {
    expect(modelos('Kuntur', 'QTR 125')).toEqual([]);
    expect(modelos('MXT', 'QTR 150')).toEqual([]);
  });
});
