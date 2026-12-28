import { estadoEfectivo, type DatosEstadoTaller } from './estado-taller.js';

const AHORA = new Date('2026-12-20T12:00:00Z');
const ANTES = new Date('2026-12-20T11:59:59Z');
const DESPUES = new Date('2026-12-20T12:00:01Z');

const taller = (datos: Partial<DatosEstadoTaller> = {}): DatosEstadoTaller => ({
  estado: 'ACTIVO',
  pruebaHasta: null,
  exentoCobro: false,
  ...datos,
});

describe('estadoEfectivo', () => {
  it('es PRUEBA mientras ahora sea anterior a prueba_hasta', () => {
    expect(estadoEfectivo(taller({ pruebaHasta: DESPUES }), null, AHORA)).toBe('PRUEBA');
  });

  it('en el instante exacto de prueba_hasta la prueba ya terminó', () => {
    expect(estadoEfectivo(taller({ pruebaHasta: AHORA }), null, AHORA)).toBe('SOLO_LECTURA');
    expect(estadoEfectivo(taller({ pruebaHasta: ANTES }), null, AHORA)).toBe('SOLO_LECTURA');
  });

  it('es ACTIVO con un periodo pagado que aún no vence', () => {
    expect(estadoEfectivo(taller(), DESPUES, AHORA)).toBe('ACTIVO');
  });

  it('un periodo pagado que vence ahora o antes ya no cuenta', () => {
    expect(estadoEfectivo(taller(), AHORA, AHORA)).toBe('SOLO_LECTURA');
    expect(estadoEfectivo(taller(), ANTES, AHORA)).toBe('SOLO_LECTURA');
  });

  it('sin prueba ni periodo es SOLO_LECTURA, sea cual sea el estado guardado', () => {
    for (const estado of ['PRUEBA', 'ACTIVO', 'SOLO_LECTURA'] as const) {
      expect(estadoEfectivo(taller({ estado }), null, AHORA)).toBe('SOLO_LECTURA');
    }
  });

  it('con la prueba vigente y un periodo pagado, la prueba va primero', () => {
    expect(estadoEfectivo(taller({ pruebaHasta: DESPUES }), DESPUES, AHORA)).toBe('PRUEBA');
  });

  it('un taller exento de cobro es siempre ACTIVO', () => {
    expect(estadoEfectivo(taller({ exentoCobro: true }), null, AHORA)).toBe('ACTIVO');
    expect(
      estadoEfectivo(
        taller({ exentoCobro: true, pruebaHasta: ANTES, estado: 'SOLO_LECTURA' }),
        null,
        AHORA,
      ),
    ).toBe('ACTIVO');
  });

  it('SUSPENDIDO manual manda sobre la prueba, el periodo y la exención', () => {
    const suspendido = taller({ estado: 'SUSPENDIDO', pruebaHasta: DESPUES, exentoCobro: true });
    expect(estadoEfectivo(suspendido, DESPUES, AHORA)).toBe('SUSPENDIDO');
  });
});
