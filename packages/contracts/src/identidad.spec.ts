import { registroCliente, verificarOtp } from './identidad.js';

describe('contratos de identidad', () => {
  it('exige la autorización de tratamiento de datos', () => {
    const base = { email: 'ana@correo.example', nombre: 'Ana' };

    expect(registroCliente.safeParse({ ...base, aceptaTratamientoDatos: true }).success).toBe(true);
    expect(registroCliente.safeParse({ ...base, aceptaTratamientoDatos: false }).success).toBe(
      false,
    );
  });

  it('acepta solo códigos de 6 dígitos', () => {
    expect(verificarOtp.safeParse({ email: 'a@b.example', codigo: '123456' }).success).toBe(true);
    expect(verificarOtp.safeParse({ email: 'a@b.example', codigo: '12345a' }).success).toBe(false);
  });
});
