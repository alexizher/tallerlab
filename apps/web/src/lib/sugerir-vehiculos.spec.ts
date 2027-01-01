import type { ModeloSugerido } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { motoresDelModelo, nombreVehiculo, sugerirVehiculos } from './sugerir-vehiculos';

const carro = (marca: string, modelo: string, frecuencia: number): ModeloSugerido => ({
  tipo: 'CARRO',
  marca,
  modelo,
  motor: 'GASOLINA',
  cilindraje: 1248,
  otrosCilindrajes: [],
  frecuencia,
});

const CATALOGO = [
  carro('Cordillera', 'Chispa', 900),
  carro('Mareva', '323', 800),
  carro('Kora', 'Pica Vibrant', 36),
  carro('Kora', 'Pica', 500),
  carro('Mareva', '2', 300),
  carro('Mareva', 'ME-5', 200),
  carro('Cóndor', 'C9', 20),
];

const buscar = (texto: string): string[] => sugerirVehiculos(CATALOGO, texto).map(nombreVehiculo);

describe('sugerirVehiculos', () => {
  it('con parte del nombre sugiere el modelo y sus versiones, el más común primero', () => {
    expect(buscar('pica')).toEqual(['Kora Pica', 'Kora Pica Vibrant']);
  });

  it('encuentra la versión con las palabras en cualquier orden', () => {
    expect(buscar('vibrant pica')).toEqual(['Kora Pica Vibrant']);
    expect(buscar('kora vib')).toEqual(['Kora Pica Vibrant']);
  });

  it('no exige guiones, tildes ni mayúsculas', () => {
    expect(buscar('ME5')).toEqual(['Mareva ME-5']);
    expect(buscar('mareva me 5')).toEqual(['Mareva ME-5']);
    expect(buscar('condor')).toEqual(['Cóndor C9']);
  });

  it('perdona confundir b con v y s con z', () => {
    expect(buscar('mareba me')).toEqual(['Mareva ME-5']);
    expect(buscar('chizpa')).toEqual(['Cordillera Chispa']);
  });

  it('una palabra exacta pesa más que un pedazo de otra', () => {
    expect(buscar('mareva 2')[0]).toBe('Mareva 2');
  });

  it('con menos de dos letras o sin coincidencias no sugiere nada', () => {
    expect(buscar('p')).toEqual([]);
    expect(buscar('  ')).toEqual([]);
    expect(buscar('ferrari')).toEqual([]);
  });

  it('corta las listas larguísimas', () => {
    const muchos = Array.from({ length: 40 }, (_, i) => carro('Ribera', `Lagos ${i}`, i));
    expect(sugerirVehiculos(muchos, 'lagos')).toHaveLength(30);
  });
});

describe('motoresDelModelo', () => {
  it('dice todos los cilindrajes en que se vende, de menor a mayor', () => {
    const chispa = {
      ...carro('Cordillera', 'Chispa', 1),
      cilindraje: 1206,
      otrosCilindrajes: [995],
    };
    expect(motoresDelModelo(chispa)).toBe('995 o 1206 cc');
  });

  it('con uno solo lo dice igual que en el resto de la aplicación', () => {
    expect(motoresDelModelo(carro('Kora', 'Pica', 1))).toBe('1248 cc');
  });
});
