/** Un enlace para poner la contraseña sirve 72 horas y una sola vez. */
export const VIGENCIA_ENLACE_CLAVE_MS = 72 * 60 * 60 * 1000;

export interface DatosEnlaceClave {
  readonly id: string;
  readonly usuarioId: string;
  readonly expiraEn: Date;
  readonly usadoEn: Date | null;
}

export type EstadoEnlace = 'VIGENTE' | 'USADO' | 'VENCIDO';

export function expiracionEnlaceDesde(ahora: Date): Date {
  return new Date(ahora.getTime() + VIGENCIA_ENLACE_CLAVE_MS);
}

export function evaluarEnlace(enlace: DatosEnlaceClave, ahora: Date): EstadoEnlace {
  if (enlace.usadoEn) return 'USADO';
  return enlace.expiraEn.getTime() <= ahora.getTime() ? 'VENCIDO' : 'VIGENTE';
}
