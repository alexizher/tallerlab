import { fechaColombia } from '../../../shared/domain/hora-colombia.js';

export type TipoAvisoSuscripcion = 'PRUEBA_3_DIAS' | 'PRUEBA_1_DIA' | 'SOLO_LECTURA';

/** Días después del fin de la prueba hasta los que todavía se avisa del paso a solo lectura. */
export const DIAS_GRACIA_AVISO_SOLO_LECTURA = 7;

const DIA_MS = 86_400_000;

/** Días de calendario (hora de Colombia) entre dos instantes: positivo si `hasta` es después. */
export function diasEntre(desde: Date, hasta: Date): number {
  const a = Date.parse(`${fechaColombia(desde)}T00:00:00Z`);
  const b = Date.parse(`${fechaColombia(hasta)}T00:00:00Z`);
  return Math.round((b - a) / DIA_MS);
}

/**
 * Qué aviso toca hoy según el fin de la prueba, comparando por día de Colombia. Con 2 o 3 días
 * restantes toca el de 3 días (si una corrida falló, el aviso llega al día siguiente); con 1,
 * el de 1 día. Una vez vencida la prueba toca el de solo lectura, durante una semana.
 */
export function avisoQueToca(pruebaHasta: Date | null, ahora: Date): TipoAvisoSuscripcion | null {
  if (!pruebaHasta) return null;
  const dias = diasEntre(ahora, pruebaHasta);
  if (dias >= 2 && dias <= 3) return 'PRUEBA_3_DIAS';
  if (dias === 1) return 'PRUEBA_1_DIA';
  if (ahora >= pruebaHasta && dias >= -DIAS_GRACIA_AVISO_SOLO_LECTURA) return 'SOLO_LECTURA';
  return null;
}

export interface TallerParaAviso {
  readonly slug: string;
  readonly nombre: string;
  readonly estado: 'PRUEBA' | 'ACTIVO' | 'SOLO_LECTURA' | 'SUSPENDIDO';
  readonly pruebaHasta: Date | null;
  readonly exentoCobro: boolean;
  readonly gratisHasta?: Date | null;
  /** Correo del administrador del taller, o null si no hay uno activo con correo. */
  readonly correoAdmin: string | null;
}

export interface AvisosSuscripcionRepositorio {
  taller(tallerId: string): Promise<TallerParaAviso | null>;
  /** true si hay un periodo pagado que termina después de `fecha`. */
  hayPeriodoPagadoDespuesDe(tallerId: string, fecha: Date): Promise<boolean>;
  /** Inserta la marca; true solo para quien la insertó (dos corridas a la vez no envían doble). */
  marcar(tallerId: string, tipo: TipoAvisoSuscripcion): Promise<boolean>;
  encolarTelegram(
    tallerId: string,
    tipo: TipoAvisoSuscripcion,
    aviso: { asunto: string; texto: string },
  ): Promise<boolean>;
  desmarcar(tallerId: string, tipo: TipoAvisoSuscripcion): Promise<void>;
}

export const AVISOS_SUSCRIPCION_REPOSITORIO = Symbol('AvisosSuscripcionRepositorio');

/** Enlace a /taller/suscripcion del taller. */
export type UrlSuscripcion = (slug: string) => string;
export const URL_SUSCRIPCION = Symbol('UrlSuscripcion');

export const urlSuscripcionDe =
  (appUrl: string, porTaller: boolean): UrlSuscripcion =>
  (slug) => {
    const url = new URL(appUrl);
    if (porTaller) url.hostname = `${slug}.${url.hostname}`;
    url.pathname = '/taller/suscripcion';
    return url.href;
  };
