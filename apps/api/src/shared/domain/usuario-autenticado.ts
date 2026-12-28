import type { Rol } from '@tallerlab/contracts';

export type { Rol };

/** Quien hace la petición, con su rol en el taller del subdominio. */
export interface UsuarioAutenticado {
  readonly id: string;
  readonly rol: Rol;
  readonly tallerId: string;
}

/** El SUPERADMIN da soporte: cuenta como personal del taller al que entra. */
export const ROLES_PERSONAL: readonly Rol[] = ['ADMIN', 'RECEPCION', 'MECANICO', 'SUPERADMIN'];

export function esPersonal(usuario: Pick<UsuarioAutenticado, 'rol'>): boolean {
  return ROLES_PERSONAL.includes(usuario.rol);
}

/** Admin del taller o soporte de la plataforma. */
export function esAdmin(usuario: Pick<UsuarioAutenticado, 'rol'>): boolean {
  return usuario.rol === 'ADMIN' || usuario.rol === 'SUPERADMIN';
}
