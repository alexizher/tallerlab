import { describe, expect, it } from 'vitest';
import { fichasParaMoto } from '../domain/fichas.js';
import { FICHAS } from './index.js';

describe('fichas técnicas cargadas', () => {
  it('todas pasan el contrato y no hay dos con la misma marca y modelo', () => {
    const claves = FICHAS.map((f) => `${f.marca}|${f.modelo}`.toLowerCase());
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('cada moto común del taller encuentra su ficha', () => {
    const casos: [string, string, string][] = [
      ['Rodar', 'Centella NS 200', 'Centella NS 200'],
      ['Centella', 'NS160 FI', 'Centella NS 160 FI'],
      ['MXT', 'QTR 125', 'QTR 125'],
      ['MXT', 'QTR150', 'QTR 150'],
      ['Rodar', 'Centella NS 200 FI', 'Centella NS 200 FI'],
      ['Kuntur', 'KTZ125E', 'KTZ 125'],
      ['Kuntur', 'KTZ 250 ABS', 'KTZ 250'],
      ['Vicuna', 'mqx125', 'MQX 125'],
      ['Nativa', 'NRE300', 'NRE 300'],
      ['QRM', 'Duque200', 'Duque 200'],
    ];
    for (const [marca, modelo, esperado] of casos) {
      expect(fichasParaMoto(FICHAS, marca, modelo)[0]?.modelo, `${marca} ${modelo}`).toBe(esperado);
    }
  });

  it('una moto sin ficha propia no recibe la de otra', () => {
    const sinFicha: [string, string][] = [
      ['Kuntur', 'KTZ 150'],
      ['Rodar', 'Centella AS 150'],
      ['Nativa', 'Alteza 150'],
      ['QRM', 'Duque 390'],
    ];
    for (const [marca, modelo] of sinFicha) {
      expect(fichasParaMoto(FICHAS, marca, modelo), `${marca} ${modelo}`).toEqual([]);
    }
  });
});
