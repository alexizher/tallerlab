import {
  DIAS_GARANTIA_TRABAJO,
  garantiasDeLaMoto,
  garantiasVigentes,
  type RepuestoConGarantia,
} from './garantias.js';

const base: RepuestoConGarantia = {
  id: 'r1',
  nombre: 'Pastillas',
  placa: 'ABC12D',
  instaladoEn: new Date('2026-10-01T15:00:00Z'),
  garantiaHasta: '2026-12-30',
  reemplazadoEn: null,
};

describe('garantías vigentes', () => {
  it('cuenta los días que faltan', () => {
    expect(garantiasVigentes([base], '2026-12-20')[0]?.diasRestantes).toBe(10);
  });

  it('sigue vigente el último día y vence al siguiente', () => {
    expect(garantiasVigentes([base], '2026-12-30')).toHaveLength(1);
    expect(garantiasVigentes([base], '2026-12-31')).toEqual([]);
  });

  it('descarta repuestos reemplazados o sin garantía', () => {
    const reemplazado = { ...base, reemplazadoEn: new Date('2026-11-01T00:00:00Z') };
    const sinGarantia = { ...base, garantiaHasta: null };

    expect(garantiasVigentes([reemplazado, sinGarantia], '2026-11-02')).toEqual([]);
  });
});

describe('garantías de la moto al abrir una orden', () => {
  const entrega = { ordenNumero: 7, entregadaEl: '2026-11-01', trabajos: ['Cambio de aceite'] };

  it(`el trabajo queda cubierto ${DIAS_GARANTIA_TRABAJO} días desde la entrega, último día incluido`, () => {
    expect(garantiasDeLaMoto([], [entrega], '2026-12-01')).toEqual([
      {
        tipo: 'TRABAJO',
        descripcion: 'Cambio de aceite',
        ordenNumero: 7,
        hasta: '2026-12-01',
        diasRestantes: 0,
      },
    ]);
    expect(garantiasDeLaMoto([], [entrega], '2026-12-02')).toEqual([]);
  });

  it('junta repuestos y trabajos, primero lo que vence antes', () => {
    const lista = garantiasDeLaMoto([{ ...base, ordenNumero: 3 }], [entrega], '2026-11-20');
    expect(lista.map((g) => [g.tipo, g.ordenNumero, g.diasRestantes])).toEqual([
      ['TRABAJO', 7, 11],
      ['REPUESTO', 3, 40],
    ]);
  });
});
