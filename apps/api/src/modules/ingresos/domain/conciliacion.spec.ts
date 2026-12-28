import { describe, expect, it } from 'vitest';
import { calcularEsperado, conciliar } from './conciliacion.js';

const EN_CERO = { EFECTIVO: 0, BREB: 0, TARJETA: 0, TRANSFERENCIA: 0, OTRO: 0 };

describe('calcularEsperado', () => {
  it('suma la base al efectivo recibido y le resta los egresos', () => {
    const esperado = calcularEsperado(
      50_000,
      [{ valor: 12_000 }, { valor: 3_000 }],
      [
        { metodo: 'EFECTIVO', total: 100_000 },
        { metodo: 'TARJETA', total: 80_000 },
      ],
    );
    expect(esperado).toEqual({ ...EN_CERO, EFECTIVO: 135_000, TARJETA: 80_000 });
  });

  it('no arrastra error de decimales', () => {
    const esperado = calcularEsperado(0.1, [], [{ metodo: 'EFECTIVO', total: 0.2 }]);
    expect(esperado.EFECTIVO).toBe(0.3);
  });
});

describe('conciliar', () => {
  const esperado = { ...EN_CERO, EFECTIVO: 135_000 };

  it('cierra sin nota cuando todo cuadra', () => {
    expect(conciliar(esperado, { contado: esperado })).toMatchObject({
      ok: true,
      value: { diferencia: EN_CERO, nota: null },
    });
  });

  it('con diferencia exige una nota', () => {
    const contado = { ...esperado, EFECTIVO: 130_000 };
    expect(conciliar(esperado, { contado })).toMatchObject({ ok: false, error: 'NOTA_REQUERIDA' });
    expect(conciliar(esperado, { contado, nota: 'Faltó un recibo' })).toMatchObject({
      ok: true,
      value: { diferencia: { ...EN_CERO, EFECTIVO: -5_000 } },
    });
  });
});
