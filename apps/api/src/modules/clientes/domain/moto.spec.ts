import { type MotoVista, puedeVerMoto } from './moto.js';

const moto: MotoVista = {
  id: 'm1',
  placa: 'ABC12D',
  marca: 'Kuntur',
  modelo: 'KMAX',
  anio: 2024,
  cilindraje: 155,
  kmActual: 1000,
  clienteId: 'c1',
  propietarioId: 'dueno',
};

describe('puedeVerMoto', () => {
  it('el dueño y el personal la ven; otro cliente no', () => {
    expect(puedeVerMoto({ id: 'dueno', rol: 'CLIENTE', tallerId: 't1' }, moto)).toBe(true);
    expect(puedeVerMoto({ id: 'otro', rol: 'CLIENTE', tallerId: 't1' }, moto)).toBe(false);
    expect(puedeVerMoto({ id: 'm', rol: 'MECANICO', tallerId: 't1' }, moto)).toBe(true);
    expect(puedeVerMoto({ id: 'r', rol: 'RECEPCION', tallerId: 't1' }, moto)).toBe(true);
  });
});
