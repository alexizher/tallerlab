import { describe, expect, it } from 'vitest';
import { enlaceWhatsapp, normalizarCelular } from './celular';
import { contactoTurno, mensajeTurno } from './pedir-turno';

describe('mensajeTurno', () => {
  it('lleva la placa y la falla, sin punto doble', () => {
    expect(mensajeTurno('ebk46q', 'Suena al frenar.')).toBe(
      'Hola, quiero un turno para el vehículo EBK46Q. Suena al frenar.',
    );
  });

  it('sirve sin placa ni falla', () => {
    expect(mensajeTurno(' ', '')).toBe('Hola, quiero un turno.');
  });
});

describe('contactoTurno', () => {
  it('prefiere WhatsApp y usa el correo si no hay número', () => {
    const correoContacto = 'taller@correo.example';
    expect(contactoTurno({ whatsapp: '3001234567', correoContacto }, 'Hola')?.url).toBe(
      'https://wa.me/573001234567?text=Hola',
    );
    expect(contactoTurno({ whatsapp: null, correoContacto }, 'Hola')).toMatchObject({
      medio: 'correo',
      url: expect.stringContaining('mailto:taller@correo.example'),
    });
  });

  it('sin WhatsApp ni correo no hay a dónde escribir', () => {
    expect(contactoTurno({ whatsapp: null, correoContacto: null }, 'Hola')).toBeNull();
  });
});

describe('celular', () => {
  it('quita espacios y el indicativo', () => {
    expect(normalizarCelular('+57 300 123 4567')).toBe('3001234567');
    expect(enlaceWhatsapp('573001234567', 'a b')).toBe('https://wa.me/573001234567?text=a%20b');
  });
});
