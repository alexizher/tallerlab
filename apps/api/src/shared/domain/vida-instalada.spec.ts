import { describe, expect, it } from 'vitest';
import { diasVida, cuandoVuelve, proximoCambio, promedioVisitas } from './vida-instalada.js';

describe('vida de un repuesto instalado', () => {
  it('meses y años respetan el calendario y ajustan el último día de mes', () => {
    expect(diasVida(new Date('2026-01-31T12:00:00Z'), 1, 'MESES')).toBe(28);
    expect(diasVida(new Date('2024-02-29T12:00:00Z'), 1, 'ANIOS')).toBe(365);
  });
  it('sin km diarios informa odómetro y tiempo; con promedio estima lo primero', () => {
    const instalado = {
      kmInstalacion: 18000,
      instaladoEn: new Date('2026-01-01T12:00:00Z'),
      vidaKm: 3000,
      vidaTiempo: 4,
      vidaUnidad: 'MESES' as const,
    };
    expect(proximoCambio(instalado, null)).toContain(
      '21.000 km o en 4 meses, lo que llegue primero',
    );
    expect(proximoCambio(instalado, 100)).toContain('31 de enero');
    expect(proximoCambio({ ...instalado, vidaKm: null, vidaTiempo: null }, 100)).toBeNull();
  });
  it('el promedio es medido entre visitas; no mezcla el dato estimado del cliente', () => {
    expect(
      promedioVisitas([
        { kmIngreso: 1500, creadaEn: new Date('2026-01-11') },
        { kmIngreso: 1000, creadaEn: new Date('2026-01-01') },
      ]),
    ).toBe(50);
    expect(promedioVisitas([{ kmIngreso: 1500, creadaEn: new Date() }])).toBeNull();
    expect(
      promedioVisitas([
        { kmIngreso: 900, creadaEn: new Date('2026-01-11') },
        { kmIngreso: 1000, creadaEn: new Date('2026-01-01') },
      ]),
    ).toBeNull();
  });
});

describe('cuándo vuelve por un servicio', () => {
  const plazo = {
    kmInstalacion: 40_000,
    vidaKm: null,
    vidaTiempo: 45,
    vidaUnidad: 'DIAS',
  } as const;

  it('dice el plazo y si va incluido', () => {
    expect(cuandoVuelve('Alineación', plazo, true)).toBe(
      'Alineación: vuelve en 45 días, sin costo',
    );
    expect(
      cuandoVuelve('Alineación', { ...plazo, vidaTiempo: 1, vidaUnidad: 'MESES' }, false),
    ).toBe('Alineación: vuelve en 1 mes');
  });

  it('con tiempo y km vale lo que llegue primero', () => {
    expect(cuandoVuelve('Alineación', { ...plazo, vidaKm: 5_000 }, true)).toBe(
      'Alineación: vuelve en 45 días o a los 45.000 km, lo que llegue primero, sin costo',
    );
  });

  it('sin plazo no dice nada', () => {
    expect(cuandoVuelve('Lavado', { ...plazo, vidaTiempo: null }, false)).toBeNull();
  });
});
