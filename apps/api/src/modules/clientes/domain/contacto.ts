import type { Rol } from '@tallerlab/contracts';

const VEN_CONTACTO: readonly Rol[] = ['ADMIN', 'RECEPCION', 'SUPERADMIN'];

/** Solo admin, recepción y soporte ven teléfono, correo y documento del cliente. */
export const veContacto = (rol: Rol): boolean => VEN_CONTACTO.includes(rol);

/** Diez dígitos o más se buscan como celular. */
export function celularBuscado(texto: string): string | null {
  const digitos = texto.replace(/\D/g, '');
  return digitos.length >= 10 ? digitos : null;
}
