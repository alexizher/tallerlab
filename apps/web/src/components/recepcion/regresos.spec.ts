import { describe, expect, it } from 'vitest';
import { cuandoSeLeDijo, plazoDeRegreso } from './regresos';

const SIN = { vidaKm: null, vidaTiempo: null, vidaUnidad: 'DIAS', sinCosto: false } as const;

describe('plazo para volver', () => {
  it('junta tiempo, km y si va sin costo', () => {
    expect(plazoDeRegreso({ ...SIN, vidaTiempo: 45, sinCosto: true })).toBe(
      'Vuelve en 45 días, sin costo',
    );
    expect(plazoDeRegreso({ ...SIN, vidaTiempo: 1, vidaUnidad: 'MESES', vidaKm: 5000 })).toBe(
      'Vuelve en 1 mes o 5.000 km',
    );
  });
  it('sin plazo no dice nada', () => expect(plazoDeRegreso(SIN)).toBeNull());
});

describe('lo que se le dijo al cliente', () => {
  const regreso = {
    lineaId: 'x',
    descripcion: 'Alineación',
    ordenNumero: 123,
    sinCosto: true,
    km: null,
    fecha: '2027-02-14',
  };
  it('da la fecha sin correrla un día', () => {
    expect(cuandoSeLeDijo(regreso)).toBe(
      'Para el 14 de febrero de 2027. Se le dijo en la orden 123.',
    );
  });
  it('también por kilometraje', () => {
    expect(cuandoSeLeDijo({ ...regreso, fecha: null, km: 45000 })).toBe(
      'Para los 45.000 km. Se le dijo en la orden 123.',
    );
  });
});
