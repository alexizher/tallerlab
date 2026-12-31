import { type LineaCobrada, resumirCobros } from './historial-cobros.js';

const KMAX = { marca: 'Kuntur', modelo: 'KMAX' };
const linea = (cambio: Partial<LineaCobrada> = {}): LineaCobrada => ({
  descripcion: 'Cambio de aceite',
  marca: null,
  precioUnitario: 20000,
  fecha: new Date('2026-12-01T15:00:00Z'),
  moto: KMAX,
  ...cambio,
});

describe('lo que el taller cobró antes', () => {
  it('prefiere el mismo modelo aunque otro sea más reciente', () => {
    const otra = linea({ precioUnitario: 45000, moto: { marca: 'Rodar', modelo: 'NS 200' } });
    const r = resumirCobros(
      [otra, linea({ moto: { marca: 'KUNTUR', modelo: 'kmax ' } })],
      'cambio de  aceite',
      KMAX,
    );
    expect(r.ultimo?.precioUnitario).toBe(20000);
  });

  it('sin el mismo modelo usa el último y dice de qué vehículo es', () => {
    const r = resumirCobros(
      [linea({ moto: { marca: 'Rodar', modelo: 'NS 200' } })],
      'Cambio de aceite',
      KMAX,
    );
    expect(r.ultimo).toEqual({
      precioUnitario: 20000,
      fecha: '2026-12-01',
      vehiculo: 'Rodar NS 200',
    });
  });

  it('no propone el precio cero de la pieza del cliente, pero sí su marca', () => {
    const r = resumirCobros(
      [linea({ precioUnitario: 0, marca: 'CHISPAX' })],
      'Cambio de aceite',
      KMAX,
    );
    expect(r).toEqual({ ultimo: null, marcas: ['CHISPAX'] });
  });

  it('ordena las marcas por uso y no mezcla otras piezas', () => {
    const r = resumirCobros(
      [
        linea({ marca: 'Ignis' }),
        linea({ marca: 'CHISPAX' }),
        linea({ marca: 'chispax' }),
        linea({ marca: 'Cadenex', descripcion: 'Cambio de aceite y cadena' }),
      ],
      'Cambio de aceite',
      KMAX,
    );
    expect(r.marcas).toEqual(['CHISPAX', 'Ignis']);
  });
});
