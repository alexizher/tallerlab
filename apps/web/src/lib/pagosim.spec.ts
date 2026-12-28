import { describe, expect, it, vi } from 'vitest';
import { asegurarSesionTokenizacionPagoSim } from './pagosim';

function crearAlmacen() {
  const valores = new Map<string, string>();
  return {
    getItem: (clave: string) => valores.get(clave) ?? null,
    setItem: (clave: string, valor: string) => {
      valores.set(clave, valor);
    },
  };
}

describe('sesión de tokenización PagoSim', () => {
  it('guarda un identificador antes del primer uso del SDK', () => {
    const almacenamiento = crearAlmacen();
    const crearId = vi.fn(() => 'sesion-prueba');

    asegurarSesionTokenizacionPagoSim(almacenamiento, crearId);

    expect(almacenamiento.getItem('keyUserIndex')).toBe('sesion-prueba');
    expect(crearId).toHaveBeenCalledOnce();
  });

  it('conserva una sesión existente', () => {
    const almacenamiento = crearAlmacen();
    almacenamiento.setItem('keyUserIndex', 'sesion-existente');
    const crearId = vi.fn(() => 'sesion-nueva');

    asegurarSesionTokenizacionPagoSim(almacenamiento, crearId);

    expect(almacenamiento.getItem('keyUserIndex')).toBe('sesion-existente');
    expect(crearId).not.toHaveBeenCalled();
  });
});
