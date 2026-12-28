import { describe, expect, it } from 'vitest';
import { necesitaAyudaAvisos } from './canales-disponibles';

describe('ayuda cuando no hay canales de celular utilizables', () => {
  it('explica el correo si hay clave push pero el navegador no lo soporta y no hay WhatsApp', () => {
    expect(necesitaAyudaAvisos('no-disponible', null)).toBe(true);
  });
  it('explica cómo habilitarlos si el permiso está bloqueado', () => {
    expect(necesitaAyudaAvisos('bloqueado', null)).toBe(true);
  });
  it('mantiene los controles cuando se puede activar push o contactar por WhatsApp', () => {
    expect(necesitaAyudaAvisos('inactivo', null)).toBe(false);
    expect(necesitaAyudaAvisos('activo', null)).toBe(false);
    expect(necesitaAyudaAvisos('no-disponible', '573001234567')).toBe(false);
  });
});
