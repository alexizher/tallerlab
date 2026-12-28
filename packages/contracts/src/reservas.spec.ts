import { confirmarReservaInvitado, reservaInvitado } from './reservas.js';

const base = {
  nombre: 'Ana Pérez',
  email: ' Ana@Correo.EXAMPLE ',
  placa: 'abc-12d',
  marca: 'Kuntur',
  modelo: 'KMAX',
  cilindraje: 155,
  kmActual: 12000,
  inicio: '2030-01-14T14:00:00.000Z',
  aceptaTratamientoDatos: true,
};

describe('contrato de reserva como invitado', () => {
  it('normaliza correo y placa y deja el celular opcional', () => {
    const datos = reservaInvitado.parse(base);

    expect(datos.email).toBe('ana@correo.example');
    expect(datos.placa).toBe('ABC12D');
    expect(datos.telefono).toBeUndefined();
  });

  it('acepta el celular con indicativo y lo normaliza', () => {
    expect(reservaInvitado.parse({ ...base, telefono: '+57 300 555 0123' }).telefono).toBe(
      '+573005550123',
    );
  });

  it('exige la aceptación del tratamiento de datos', () => {
    expect(reservaInvitado.safeParse({ ...base, aceptaTratamientoDatos: false }).success).toBe(
      false,
    );
    const { aceptaTratamientoDatos: _omitida, ...sin } = base;
    expect(reservaInvitado.safeParse(sin).success).toBe(false);
  });

  it('rechaza correo, placa y celular inválidos', () => {
    expect(reservaInvitado.safeParse({ ...base, email: 'sin-arroba' }).success).toBe(false);
    expect(reservaInvitado.safeParse({ ...base, placa: 'AB1234' }).success).toBe(false);
    expect(reservaInvitado.safeParse({ ...base, telefono: '6041234567' }).success).toBe(false);
  });

  it('acepta nombres con tildes y rechaza URLs, números y saltos de línea', () => {
    expect(reservaInvitado.safeParse({ ...base, nombre: "María-José O'Neil" }).success).toBe(true);
    for (const nombre of [
      'http://malo.example',
      'visita malo.example/pago',
      'Ana\nPérez',
      'Ana 123',
      'x'.repeat(81),
    ]) {
      expect(reservaInvitado.safeParse({ ...base, nombre }).success).toBe(false);
    }
  });

  it('exige un cilindraje razonable para el tipo de vehículo de la placa', () => {
    expect(reservaInvitado.safeParse({ ...base, cilindraje: 10 }).success).toBe(false);
    expect(reservaInvitado.safeParse({ ...base, cilindraje: 4000 }).success).toBe(false);
    const carro = { ...base, placa: 'abc 123', marca: 'Ribera', modelo: 'Lagos' };
    expect(reservaInvitado.safeParse({ ...carro, cilindraje: 1598 }).success).toBe(true);
    expect(reservaInvitado.safeParse({ ...carro, cilindraje: 125 }).success).toBe(false);
  });
});

describe('contrato de confirmación', () => {
  it('solo acepta tokens con el formato del enlace', () => {
    expect(confirmarReservaInvitado.safeParse({ token: 'a'.repeat(32) }).success).toBe(true);
    expect(confirmarReservaInvitado.safeParse({ token: 'corto' }).success).toBe(false);
  });
});
