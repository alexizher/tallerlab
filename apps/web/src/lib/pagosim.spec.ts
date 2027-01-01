import { describe, expect, it, vi } from 'vitest';
import {
  anotarRechazo,
  asegurarSesionTokenizacionPagoSim,
  leerRechazoTarjeta,
  minutosDeEspera,
} from './pagosim';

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

    expect(almacenamiento.getItem('pagosim.sesion')).toBe('sesion-prueba');
    expect(crearId).toHaveBeenCalledOnce();
  });

  it('conserva una sesión existente', () => {
    const almacenamiento = crearAlmacen();
    almacenamiento.setItem('pagosim.sesion', 'sesion-existente');
    const crearId = vi.fn(() => 'sesion-nueva');

    asegurarSesionTokenizacionPagoSim(almacenamiento, crearId);

    expect(almacenamiento.getItem('pagosim.sesion')).toBe('sesion-existente');
    expect(crearId).not.toHaveBeenCalled();
  });
});

describe('espera tras un rechazo', () => {
  const MINUTO = 60_000;
  const RECHAZO = 1_798_500_000_000;

  it('cuenta los minutos que faltan y se libera a los diez', () => {
    const almacen = crearAlmacen();
    expect(minutosDeEspera(almacen, RECHAZO)).toBe(0);
    anotarRechazo(almacen, RECHAZO);
    expect(minutosDeEspera(almacen, RECHAZO)).toBe(10);
    expect(minutosDeEspera(almacen, RECHAZO + 8.5 * MINUTO)).toBe(2);
    expect(minutosDeEspera(almacen, RECHAZO + 10 * MINUTO)).toBe(0);
  });

  it('un valor dañado o en el futuro no impide pagar', () => {
    const almacen = crearAlmacen();
    almacen.setItem('tallerlab.pago-rechazado', 'x');
    expect(minutosDeEspera(almacen, RECHAZO)).toBe(0);
    anotarRechazo(almacen, RECHAZO + MINUTO);
    expect(minutosDeEspera(almacen, RECHAZO)).toBe(0);
  });
});

describe('rechazo de la tarjeta', () => {
  it('con un motivo de PagoSim avisa del posible bloqueo del banco y de no repetir', () => {
    const { motivo, mensaje } = leerRechazoTarjeta({
      status: false,
      data: { description: ' Error general. Datos de la tarjeta inválidos. ' },
    });
    expect(motivo).toBe('Error general. Datos de la tarjeta inválidos.');
    expect(mensaje).toContain('"Error general. Datos de la tarjeta inválidos". Si');
    expect(mensaje).toContain('tu banco o billetera pudo bloquear la compra');
    expect(mensaje).toContain('No repitas el pago');
  });

  it('un campo que el SDK no acepta pide revisar los datos, sin culpar al banco', () => {
    const { motivo, mensaje } = leerRechazoTarjeta('The format is incorrect: number');
    expect(motivo).toBe('The format is incorrect: number');
    expect(mensaje).toMatch(/Revisa el número, el vencimiento y el CVC/);
    expect(mensaje).not.toMatch(/banco/);
  });

  it.each([undefined, null, {}, { data: {} }, { data: { description: '' } }, { data: null }])(
    'sin motivo (%j) lo dice y pide revisar antes de repetir',
    (fallo) => {
      const { motivo, mensaje } = leerRechazoTarjeta(fallo);
      expect(motivo).toBe('sin motivo de PagoSim');
      expect(mensaje).toMatch(/no dio un motivo.*No repitas el pago/);
    },
  );
});
