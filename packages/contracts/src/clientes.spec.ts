import { actualizarPerfil } from './clientes.js';
import { crearMoto } from './motos.js';

describe('contratos de clientes y motos', () => {
  it('normaliza la placa de moto o carro y rechaza otros formatos', () => {
    const base = { marca: 'Kuntur', modelo: 'KMAX', anio: 2024, cilindraje: 155, kmActual: 0 };

    expect(crearMoto.parse({ ...base, placa: 'abc-12d' }).placa).toBe('ABC12D');
    expect(crearMoto.parse({ ...base, placa: 'abc-123' }).placa).toBe('ABC123');
    expect(crearMoto.safeParse({ ...base, placa: '123ABC' }).success).toBe(false);
  });

  it('acepta celulares colombianos con o sin indicativo', () => {
    expect(actualizarPerfil.parse({ telefono: '+57 300 555 0123' }).telefono).toBe('+573005550123');
    expect(actualizarPerfil.safeParse({ telefono: '6041234567' }).success).toBe(false);
  });
});
