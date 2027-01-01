import { describe, expect, it } from 'vitest';
import { esTabla, revisionQueToca } from './revisiones';

const fuente = { archivo: 'manual.pdf', pagina: 1 };
const t = (cadaKm: number, tarea: string) => ({ cadaKm, tarea, fuente });

const TABLA = [t(4000, 'Aceite: cambiar'), t(8000, 'Aceite: cambiar'), t(8000, 'Bujía: cambiar')];
/** Como el de la Centella NS 200: cada trabajo dice cada cuánto se hace. */
const INTERVALOS = [
  t(500, 'Primer cambio de aceite'),
  t(2500, 'Cambiar aceite de motor (cada 2500 km)'),
  t(15000, 'Reemplazar filtro de combustible (cada 15000 km)'),
];

describe('revisión que le toca a la moto', () => {
  it('con tabla, es la última que ya pasó', () => {
    expect(esTabla(TABLA)).toBe(true);
    expect(revisionQueToca(TABLA, 8120)?.[0]).toBe(8000);
  });
  it('con intervalos no se señala ninguna: a los 15.000 km faltaría el aceite', () => {
    expect(esTabla(INTERVALOS)).toBe(false);
    expect(revisionQueToca(INTERVALOS, 15000)).toBeNull();
  });
  it('sin mantenimiento no hay revisión', () => {
    expect(revisionQueToca([], 8000)).toBeNull();
  });
});
