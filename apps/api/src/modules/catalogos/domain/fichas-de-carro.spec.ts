import type { FichaTecnica } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { FICHAS } from '../fichas/index.js';
import { fichaSegura, fichasParaVehiculo, type VehiculoDeFicha } from './fichas.js';
import { piezasDeFicha } from './piezas-de-ficha.js';

const carro = (
  marca: string,
  modelo: string,
  anio: number | null = null,
  cilindraje: number | null = null,
): VehiculoDeFicha => ({ placa: 'ABC123', marca, modelo, anio, cilindraje, motor: null });
const nombres = (v: VehiculoDeFicha) => fichasParaVehiculo(FICHAS, v).map((f) => f.modelo);
const deModelo = (modelo: string): FichaTecnica => {
  const ficha = FICHAS.find((f) => f.tipo === 'CARRO' && f.modelo === modelo);
  if (!ficha) throw new Error(`Sin ficha ${modelo}`);
  return ficha;
};

describe('la ficha de un carro', () => {
  it.each<[VehiculoDeFicha, string]>([
    [carro('Kora', 'Pica Vibrant', 2022, 1248), 'Pica 1.2'],
    [carro('KORA', 'pica ion', 2015, 1248), 'Pica 1.25 (2012-2017)'],
    [carro('Kora', 'Pica', 2020, 998), 'Pica 1.0'],
    [carro('Cordillera', 'Onice LTZ', 2023, 999), 'Onice 1.0 Turbo'],
    [carro('Cordillera', 'Onice LT', 2017, 1389), 'Onice 1.4'],
    [carro('Hidalga', 'Tunal', 2013, 2359), 'Tunal 2.4 (2010-2015)'],
    [carro('Mareva', '2 Gran Turismo', 2020, 1496), '2 1.5'],
    [carro('Mareva', 'Mareva2', 2020, 1496), '2 1.5'],
    [carro('Valderrama', 'Gola Trend', 2016, 1598), 'Gola 1.6 (2013-2018)'],
  ])('sale por nombre, año y cilindraje: %o', (v, esperada) => {
    expect(nombres(v)).toEqual([esperada]);
    expect(fichaSegura(FICHAS, v)?.modelo).toBe(esperada);
  });

  it('sin año ni cilindraje deja escoger y no llena sola la cotización', () => {
    const sinDatos = carro('Cordillera', 'Onice');
    expect(nombres(sinDatos)).toEqual(['Onice 1.0 Turbo', 'Onice 1.4']);
    expect(fichaSegura(FICHAS, sinDatos)).toBeNull();
  });

  it('con dos motores del mismo cilindraje deja escoger', () => {
    const tunal = carro('Hidalga', 'Tunal', 2013, 1998);
    expect(nombres(tunal)).toHaveLength(2);
    expect(fichaSegura(FICHAS, tunal)).toBeNull();
    expect(nombres({ ...tunal, motor: 'DIESEL' })).toEqual(['Tunal 2.0 diésel (2010-2015)']);
  });

  it('el año límite de la generación cuenta y el siguiente no', () => {
    expect(nombres(carro('Hidalga', 'Tunal', 2015, 2359))).toHaveLength(1);
    expect(nombres(carro('Hidalga', 'Tunal', 2016, 2359))).toEqual([]);
  });

  it('no aparece por parte de otra palabra ni con otro motor', () => {
    expect(nombres(carro('Kora', 'Picante', 2022, 1248))).toEqual([]);
    expect(nombres(carro('Mareva', '2018', 2018, 1496))).toEqual([]);
    expect(nombres(carro('Cordillera', 'Onice', 2018, 1796))).toEqual([]);
  });

  it('no le llega a una moto, ni la de moto a un carro', () => {
    expect(nombres({ ...carro('Kora', 'Pica'), placa: 'ABC12D' })).toEqual([]);
    expect(nombres(carro('Nativa', 'NB 190R'))).toEqual([]);
  });
});

describe('el cambio de aceite en la tabla de revisiones', () => {
  const conAceite = (modelo: string) =>
    deModelo(modelo)
      .mantenimiento.filter((t) => t.tarea === 'Aceite de motor y filtro: cambiar')
      .map((t) => t.cadaKm);

  it('va en las revisiones y no donde solo tocan las bujías', () => {
    expect(conAceite('Tunal 2.4 (2010-2015)')).toEqual([
      15000, 30000, 45000, 60000, 75000, 90000, 105000, 120000,
    ]);
  });

  it('va en cada visita aunque el manual lo cambie antes', () => {
    expect(conAceite('Pica 1.2')).toContain(15000);
  });
});

describe('lo que la ficha de un carro llena al cotizar', () => {
  it('usa el intervalo escrito, no el salto de la tabla', () => {
    const [aceite] = piezasDeFicha(deModelo('2 1.5')).repuestos;
    expect(aceite).toMatchObject({
      nombre: 'Aceite de motor SAE 0W20',
      nota: 'Lleva 4,2 L',
      vidaKm: 5000,
    });
  });

  it('ofrece cada viscosidad que admite el manual', () => {
    const { repuestos } = piezasDeFicha(deModelo('Onice 1.0 Turbo'));
    expect(repuestos.slice(0, 2).map((r) => r.nombre)).toEqual([
      'Aceite de motor SAE 5W30',
      'Aceite de motor SAE 0W20',
    ]);
  });

  it('no ofrece para el cambio el aceite que solo sirve en emergencia', () => {
    const piezas = piezasDeFicha(deModelo('Gola 1.6 (2013-2018)')).repuestos.map((r) => r.nombre);
    expect(piezas.join()).not.toMatch(/\dW\d/);
  });

  it('no confunde las correas del motor con la de una scooter', () => {
    const cambios = piezasDeFicha(deModelo('Onice 1.4')).repuestos.map((r) => r.nombre);
    expect(cambios).toContain('Correa de repartición');
    expect(cambios).not.toContain('Correa de transmisión CVT');
  });
});
