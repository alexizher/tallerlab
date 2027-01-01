import { MOTIVO_MODO_PRUEBAS, modoCoincide, sinPagoDePrueba } from './modo-de-pago.js';
import type { ResultadoPasarela } from './pasarela-pago.js';

const resultado = (cambios: Partial<ResultadoPasarela>): ResultadoPasarela => ({
  estado: 'APROBADO',
  refPagoSim: 'ref-1',
  transaccionId: 'tx-1',
  bill: 'TLB-1',
  monto: '5000',
  moneda: 'COP',
  razon: 'Aprobada',
  prueba: true,
  ...cambios,
});

describe('un pago de prueba cuando se cobra de verdad', () => {
  it.each(['APROBADO', 'PENDIENTE'] as const)('%s queda fallido, con el motivo', (estado) => {
    const leido = sinPagoDePrueba(resultado({ estado }), false);
    expect(leido).toMatchObject({ estado: 'FALLIDO', razon: MOTIVO_MODO_PRUEBAS });
    expect(modoCoincide(leido, false)).toBe(true);
  });

  it('un rechazo conserva su razón y cierra el cobro', () => {
    const rechazo = resultado({ estado: 'RECHAZADO', razon: 'Fondos insuficientes' });
    expect(sinPagoDePrueba(rechazo, false)).toBe(rechazo);
    expect(modoCoincide(rechazo, false)).toBe(true);
  });
});

it('en modo pruebas un pago de prueba se aprueba', () => {
  const aprobado = resultado({});
  expect(sinPagoDePrueba(aprobado, true)).toBe(aprobado);
  expect(modoCoincide(aprobado, true)).toBe(true);
});

it.each([
  ['real con TallerLab en pruebas', false, true],
  ['sin modo con TallerLab cobrando de verdad', null, false],
])('un pago %s no se cierra solo: pudo mover plata', (_caso, prueba, esperada) => {
  const aprobado = resultado({ prueba });
  expect(sinPagoDePrueba(aprobado, esperada)).toBe(aprobado);
  expect(modoCoincide(aprobado, esperada)).toBe(false);
});
