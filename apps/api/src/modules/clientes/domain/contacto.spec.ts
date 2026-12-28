import { celularBuscado, veContacto } from './contacto.js';

describe('contacto del cliente en el taller', () => {
  it('solo admin y recepción lo ven', () => {
    expect(veContacto('ADMIN')).toBe(true);
    expect(veContacto('RECEPCION')).toBe(true);
    expect(veContacto('MECANICO')).toBe(false);
    expect(veContacto('CLIENTE')).toBe(false);
  });

  it('reconoce un celular escrito con espacios o prefijo', () => {
    expect(celularBuscado('+57 300 123 4567')).toBe('573001234567');
    expect(celularBuscado('ABC12D')).toBeNull();
    expect(celularBuscado('300 12')).toBeNull();
  });
});
