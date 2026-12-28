import type { Sesion } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { esPersonal, sesionParaLaPantalla } from './roles';

const sesion = (rol: Sesion['usuario']['rol']): Sesion => ({
  accessToken: 't',
  usuario: { id: 'u1', rol },
});

describe('roles en la pantalla', () => {
  it('el soporte de la plataforma ve las pantallas del admin', () => {
    expect(sesionParaLaPantalla(sesion('SUPERADMIN')).usuario.rol).toBe('ADMIN');
  });

  it('los demás roles quedan como están', () => {
    for (const rol of ['ADMIN', 'RECEPCION', 'MECANICO', 'CLIENTE'] as const) {
      expect(sesionParaLaPantalla(sesion(rol)).usuario.rol).toBe(rol);
    }
    expect(esPersonal('CLIENTE')).toBe(false);
  });
});
