import type { Rol, Sesion } from '@tallerlab/contracts';

export function esPersonal(rol: Rol): boolean {
  return rol !== 'CLIENTE';
}

/**
 * El soporte de la plataforma (SUPERADMIN) ve en cada taller las pantallas del admin,
 * porque la API lo trata como personal con todos los permisos.
 */
export function sesionParaLaPantalla(sesion: Sesion): Sesion {
  if (sesion.usuario.rol !== 'SUPERADMIN') return sesion;
  return { ...sesion, usuario: { ...sesion.usuario, rol: 'ADMIN' } };
}
