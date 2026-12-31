import { describe, expect, it } from 'vitest';
import { checkout } from './cobros.controller.js';

const cuerpo = (ciudad: string) => ({
  nombre: 'Ana',
  apellido: 'Paz',
  email: 'ana@example.example',
  tipoDocumento: 'CC',
  documento: '1234567',
  contacto: {
    direccion: 'Calle 10 # 5-20',
    departamento: 'Antioquia',
    ciudad,
    celular: '3001234567',
    telefono: null,
  },
  tokenTarjeta: 'tok',
  aceptaRenovacion: true,
  coberturaHasta: null,
});

describe('cuerpo del cobro', () => {
  it.each([
    ['medellin', 'Medellín'],
    // Una página abierta antes de existir la lista todavía manda la ciudad escrita a mano.
    ['Medellín, Antioquia', 'Medellín, Antioquia'],
  ])('con la ciudad "%s" cobra y guarda "%s"', (ciudad, esperada) => {
    expect(checkout.parse(cuerpo(ciudad)).contacto.ciudad).toBe(esperada);
  });

  it('conserva la revisión del documento', () => {
    expect(checkout.safeParse({ ...cuerpo('Medellín'), documento: '12A45' }).success).toBe(false);
  });
});
