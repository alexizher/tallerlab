import type { CambioAnotado, PiezasDeFicha } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import {
  conMarca,
  motivoDeCambio,
  revisionesCercanas,
  sinLoAnotado,
  yaToca,
} from './plan-de-ficha';

const plan = [1000, 3000, 6000].map((km) => ({ km, trabajos: [`Trabajo de ${km}`] }));
const cercanas = (km: number) => {
  const { actual, siguiente } = revisionesCercanas(plan, km);
  return [actual?.km ?? null, siguiente?.km ?? null];
};

describe('revisión que corresponde al kilometraje', () => {
  it('es la última que ya pasó, con la que sigue', () => {
    expect(cercanas(3800)).toEqual([3000, 6000]);
  });
  it('cuenta la que está a menos de 500 km', () => {
    expect(cercanas(2600)).toEqual([3000, 6000]);
    expect(cercanas(2400)).toEqual([1000, 3000]);
  });
  it('una moto nueva solo tiene la que sigue', () => {
    expect(cercanas(100)).toEqual([null, 1000]);
  });
  it('después de la última de la tabla no dice nada', () => {
    expect(cercanas(6400)).toEqual([6000, null]);
    expect(cercanas(6600)).toEqual([null, null]);
    expect(cercanas(Number.NaN)).toEqual([null, null]);
  });
});

describe('por qué hace falta, según la ficha', () => {
  const ficha: PiezasDeFicha = {
    modelo: 'MXT QTR 125',
    repuestos: [
      { nombre: 'Bujía CHISPAX D8-DEMO', marca: 'CHISPAX', nota: null, vidaKm: 12500 },
      { nombre: 'Batería', marca: null, nota: null, vidaKm: null },
    ],
    trabajos: [],
    plan: [],
  };
  it('cita el intervalo y el kilometraje', () => {
    expect(motivoDeCambio(ficha, [], 'Bujía CHISPAX D8-DEMO', 13200)).toBe(
      'El plan de mantenimiento de la MXT QTR 125 manda cambiar esta pieza cada 12.500 km y tu moto tiene 13.200 km.',
    );
  });
  it('no dice nada si no le toca, no hay intervalo o la pieza no es de la ficha', () => {
    expect(motivoDeCambio(ficha, [], 'Bujía CHISPAX D8-DEMO', 9000)).toBeNull();
    expect(motivoDeCambio(ficha, [], 'Batería', 50000)).toBeNull();
    expect(motivoDeCambio(ficha, [], 'Bujía', 50000)).toBeNull();
    expect(motivoDeCambio(null, [], 'Bujía CHISPAX D8-DEMO', 50000)).toBeNull();
  });
});

describe('lo que el mecánico anotó manda sobre el manual', () => {
  const ficha: PiezasDeFicha = {
    modelo: 'Nativa Alteza 125',
    repuestos: [
      { nombre: 'Aceite de motor SAE 10W30', marca: null, nota: null, vidaKm: 3000 },
      { nombre: 'Filtro de aire', marca: null, nota: null, vidaKm: 12000 },
    ],
    trabajos: [],
    plan: [],
  };
  const aceite: CambioAnotado = {
    descripcion: 'Lubrio 7100 10W40',
    marca: 'Lubrio',
    kmInstalacion: 12000,
    vidaKm: 10000,
  };

  it('un aceite de 10.000 km no se pide a los 3.000 del manual', () => {
    expect(motivoDeCambio(ficha, [aceite], 'Aceite de motor SAE 10W30', 15500)).toBeNull();
    expect(motivoDeCambio(ficha, [aceite], 'Aceite de motor SAE 10W30', 22100)).toBe(
      'Esta pieza se puso a los 12.000 km, dura 10.000 km y tu vehículo ya tiene 22.100 km.',
    );
  });

  it('sirve sin ficha, como en los carros', () => {
    expect(motivoDeCambio(null, [aceite], 'Aceite Lubral 5W30', 22100)).toContain('dura 10.000 km');
  });

  it('lo que no está anotado sigue el manual', () => {
    expect(motivoDeCambio(ficha, [aceite], 'Filtro de aire', 15500)).toContain('cada 12.000 km');
  });

  it('no repite la marca si ya va en el nombre', () => {
    expect(conMarca(aceite)).toBe('Lubrio 7100 10W40');
    expect(conMarca({ ...aceite, descripcion: 'Aceite 10W40' })).toBe('Aceite 10W40 Lubrio');
  });

  it('avisa desde 500 km antes', () => {
    expect(yaToca(aceite, 21499)).toBe(false);
    expect(yaToca(aceite, 21500)).toBe(true);
  });

  it('quita de la lista del manual solo el cambio de lo anotado', () => {
    const trabajos = [
      'Cambiar aceite de motor (cada 3.000 km)',
      'Cambiar aceite de transmisión',
      'Cambiar filtro de aceite',
      'Inspeccionar línea de combustible',
    ];
    expect(sinLoAnotado(trabajos, [aceite])).toEqual(trabajos.slice(1));
    expect(sinLoAnotado(trabajos, [])).toEqual(trabajos);
  });
});
