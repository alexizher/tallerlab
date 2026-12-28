export const VIGENCIA_REFRESH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Tiempo en que se acepta repetir un token ya usado. Cubre dos pestañas que renuevan a la
 * vez y la respuesta que se pierde por mala señal; sin él, eso cerraba la sesión.
 */
export const MARGEN_REUSO_MS = 30 * 1000;

export interface DatosRefreshToken {
  readonly id: string;
  readonly usuarioId: string;
  readonly tallerId: string;
  readonly familia: string;
  readonly expiraEn: Date;
  readonly usadoEn: Date | null;
  readonly revocadoEn: Date | null;
}

export type UsoRefresh = 'VALIDO' | 'RECIEN_USADO' | 'EXPIRADO' | 'REUTILIZADO';

/**
 * Un refresh token sirve una sola vez, con un margen corto para repetirlo. Si llega uno
 * revocado o usado hace más del margen, alguien lo copió: se revoca toda la familia
 * (todas las sesiones derivadas).
 */
export function evaluarUso(token: DatosRefreshToken, ahora: Date): UsoRefresh {
  if (token.revocadoEn) return 'REUTILIZADO';
  if (token.usadoEn) {
    const desdeUso = ahora.getTime() - token.usadoEn.getTime();
    return desdeUso < MARGEN_REUSO_MS ? 'RECIEN_USADO' : 'REUTILIZADO';
  }
  if (ahora >= token.expiraEn) return 'EXPIRADO';
  return 'VALIDO';
}

export function expiracionRefreshDesde(ahora: Date): Date {
  return new Date(ahora.getTime() + VIGENCIA_REFRESH_MS);
}
